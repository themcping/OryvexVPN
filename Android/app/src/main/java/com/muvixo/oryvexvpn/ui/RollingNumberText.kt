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

private fun isNumericRunChar(ch: Char): Boolean =
    digitValueOf(ch) != null || ch == '.' || ch == ',' || ch == '\u066B' || ch == ':'

private sealed class RollingSegment {
    data class Num(val text: String, val startIndex: Int) : RollingSegment()
    data class Label(val text: String) : RollingSegment()
}

private fun tokenizeRolling(raw: String): List<RollingSegment> {
    val out = ArrayList<RollingSegment>()
    var i = 0
    while (i < raw.length) {
        if (digitValueOf(raw[i]) != null) {
            val start = i
            while (i < raw.length && isNumericRunChar(raw[i])) {
                if (digitValueOf(raw[i]) == null && (i + 1 >= raw.length || digitValueOf(raw[i + 1]) == null)) {
                    break
                }
                i++
            }
            out.add(RollingSegment.Num(raw.substring(start, i), start))
        } else {
            val start = i
            while (i < raw.length && digitValueOf(raw[i]) == null) {
                i++
            }
            out.add(RollingSegment.Label(raw.substring(start, i)))
        }
    }
    return out
}

/**
 * Smooth odometer / rolling-reel numeric display for live speed (KB/s, MB/s, used data) and ping (ms).
 * Only numeric digit runs animate vertically in LTR while unit text stays unbroken in natural
 * layout direction so Persian/Arabic shaping and RTL ordering never break.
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
    val segments = remember(text) { tokenizeRolling(text) }

    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        for (seg in segments) {
            when (seg) {
                is RollingSegment.Label -> {
                    Text(
                        text = seg.text,
                        style = tnumStyle,
                        color = color,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                is RollingSegment.Num -> {
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            for (offset in seg.text.indices) {
                                val ch = seg.text[offset]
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
                                    val prevDigit = oldText.getOrNull(seg.startIndex + offset)?.let(::digitValueOf)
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
                                        label = "rolling_digit_${seg.startIndex + offset}",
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
            }
        }
    }
}
