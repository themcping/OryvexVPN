package com.muvixo.oryvexvpn.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.LayoutDirection

private fun digitValueOf(ch: Char): Int? = when (ch) {
    in '0'..'9' -> ch - '0'
    in '\u06F0'..'\u06F9' -> ch - '\u06F0'
    else -> null
}

/**
 * Smooth odometer / rolling-reel numeric display for live speed (KB/s, MB/s, used data) and ping (ms).
 * Animates only numeric digit slots vertically (up when increasing, down when decreasing) while
 * keeping punctuation and unit labels rock-steady.
 */
@Composable
fun RollingNumberText(
    text: String,
    style: TextStyle,
    color: Color,
    modifier: Modifier = Modifier,
) {
    var previous by remember { mutableStateOf(text) }
    val oldText = previous
    SideEffect { previous = text }

    val tnumStyle = remember(style) { style.copy(fontFeatureSettings = "tnum") }

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
            for (i in text.indices) {
                val ch = text[i]
                val curDigit = digitValueOf(ch)
                if (curDigit == null) {
                    Text(
                        text = ch.toString(),
                        style = tnumStyle,
                        color = color,
                        maxLines = 1,
                        softWrap = false,
                    )
                } else {
                    val prevDigit = oldText.getOrNull(i)?.let(::digitValueOf)
                    val upward = prevDigit == null || curDigit >= prevDigit
                    AnimatedContent(
                        targetState = ch,
                        transitionSpec = {
                            val dur = 260
                            if (upward) {
                                (slideInVertically(tween(dur, easing = FastOutSlowInEasing)) { it } + fadeIn(tween(dur)))
                                    .togetherWith(slideOutVertically(tween(dur, easing = FastOutSlowInEasing)) { -it } + fadeOut(tween(dur)))
                            } else {
                                (slideInVertically(tween(dur, easing = FastOutSlowInEasing)) { -it } + fadeIn(tween(dur)))
                                    .togetherWith(slideOutVertically(tween(dur, easing = FastOutSlowInEasing)) { it } + fadeOut(tween(dur)))
                            }
                        },
                        label = "rolling_digit_$i",
                    ) { targetChar ->
                        Text(
                            text = targetChar.toString(),
                            style = tnumStyle,
                            color = color,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }
        }
    }
}
