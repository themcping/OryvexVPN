package com.muvixo.oryvexvpn.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.ClickableText
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private const val GITHUB_REPO = "https://github.com/TheMcPing/OryvexVPN"

private sealed interface MdBlock {
    data class Heading(val level: Int, val text: String) : MdBlock
    data class Paragraph(val text: String) : MdBlock
    data class BulletItem(val indent: Int, val text: String) : MdBlock
    data class NumberedItem(val indent: Int, val number: String, val text: String) : MdBlock
    data class CheckItem(val indent: Int, val checked: Boolean, val text: String) : MdBlock
    data class Quote(val text: String) : MdBlock
    data class CodeBlock(val lang: String, val code: String) : MdBlock
    data class Table(val headers: List<String>, val rows: List<List<String>>) : MdBlock
    data object Divider : MdBlock
}

private fun hasRtlChar(text: String): Boolean = text.any { ch ->
    val dir = Character.getDirectionality(ch)
    dir == Character.DIRECTIONALITY_RIGHT_TO_LEFT || dir == Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC
}

private fun parseMarkdownBlocks(raw: String): List<MdBlock> {
    val lines = raw.replace("\r\n", "\n").lines()
    val blocks = mutableListOf<MdBlock>()
    var i = 0
    while (i < lines.size) {
        val line = lines[i]
        val trimmed = line.trim()
        if (trimmed.isEmpty() || trimmed.equals("<div dir=\"rtl\">", true) || trimmed.equals("</div>", true)) {
            i++
            continue
        }
        // Fenced code block
        if (trimmed.startsWith("```")) {
            val lang = trimmed.removePrefix("```").trim()
            val codeLines = mutableListOf<String>()
            i++
            while (i < lines.size && !lines[i].trim().startsWith("```")) {
                codeLines += lines[i]
                i++
            }
            if (i < lines.size) i++
            blocks += MdBlock.CodeBlock(lang, codeLines.joinToString("\n"))
            continue
        }
        // Horizontal rule
        if (Regex("^([-*_]){3,}$").matches(trimmed)) {
            blocks += MdBlock.Divider
            i++
            continue
        }
        // Headings H1-H4
        Regex("^(#{1,4})\\s+(.+)$").matchEntire(trimmed)?.let { m ->
            blocks += MdBlock.Heading(m.groupValues[1].length, m.groupValues[2].trim())
            i++
            continue
        }
        // Table (header + separator)
        if (trimmed.contains('|') && i + 1 < lines.size && Regex("^\\s*\\|?[\\s:|-]+\\|?\\s*$").matches(lines[i + 1]) && lines[i + 1].contains('-')) {
            fun splitRow(r: String): List<String> = r.trim().removePrefix("|").removeSuffix("|").split('|').map { it.trim() }
            val headers = splitRow(trimmed)
            i += 2
            val rows = mutableListOf<List<String>>()
            while (i < lines.size && lines[i].trim().contains('|') && lines[i].trim().isNotEmpty()) {
                rows += splitRow(lines[i])
                i++
            }
            if (headers.isNotEmpty()) blocks += MdBlock.Table(headers, rows)
            continue
        }
        // Blockquote
        if (trimmed.startsWith(">")) {
            val quoteLines = mutableListOf<String>()
            while (i < lines.size && lines[i].trim().startsWith(">")) {
                quoteLines += lines[i].trim().removePrefix(">").trim()
                i++
            }
            blocks += MdBlock.Quote(quoteLines.joinToString("\n"))
            continue
        }
        // Checklist
        Regex("^(\\s*)[-*+]\\s+\\[([ xX])]\\s+(.+)$").matchEntire(line)?.let { m ->
            val indent = (m.groupValues[1].length / 2).coerceIn(0, 3)
            blocks += MdBlock.CheckItem(indent, m.groupValues[2].equals("x", true), m.groupValues[3].trim())
            i++
            continue
        }
        // Bullet list
        Regex("^(\\s*)[-*+]\\s+(.+)$").matchEntire(line)?.let { m ->
            val indent = (m.groupValues[1].length / 2).coerceIn(0, 3)
            blocks += MdBlock.BulletItem(indent, m.groupValues[2].trim())
            i++
            continue
        }
        // Numbered list
        Regex("^(\\s*)(\\d+\\.)\\s+(.+)$").matchEntire(line)?.let { m ->
            val indent = (m.groupValues[1].length / 2).coerceIn(0, 3)
            blocks += MdBlock.NumberedItem(indent, m.groupValues[2], m.groupValues[3].trim())
            i++
            continue
        }
        // Paragraph
        val para = mutableListOf(trimmed)
        i++
        while (i < lines.size) {
            val next = lines[i].trim()
            if (next.isEmpty() || next.startsWith("#") || next.startsWith("```") || next.startsWith(">") ||
                Regex("^([-*_]){3,}$").matches(next) || Regex("^[-*+]\\s+").containsMatchIn(next) ||
                Regex("^\\d+\\.\\s+").containsMatchIn(next)
            ) break
            para += next
            i++
        }
        blocks += MdBlock.Paragraph(para.joinToString(" "))
    }
    return blocks
}

private val INLINE_TOKEN = Regex(
    "(\\[([^\\]]+)]\\((https?://[^)\\s]+)\\))" + // [text](url)
        "|(`([^`]+)`)" +                          // `code`
        "|(\\*\\*\\*(.+?)\\*\\*\\*)" +            // ***bold italic***
        "|(\\*\\*(.+?)\\*\\*)" +                  // **bold**
        "|(~~(.+?)~~)" +                          // ~~strike~~
        "|((?<!\\*)\\*([^*]+)\\*(?!\\*))" +       // *italic*
        "|((?<![\\w/])#(\\d{1,6})\\b)" +          // #123 PR/Issue
        "|((?<![\\w@])@([A-Za-z0-9_-]{2,39})\\b)" // @user
)

private fun buildInlineMarkdown(
    text: String,
    linkColor: Color,
    codeBg: Color,
    codeColor: Color,
    monoFont: FontFamily,
): AnnotatedString = buildAnnotatedString {
    var cursor = 0
    for (m in INLINE_TOKEN.findAll(text)) {
        if (m.range.first > cursor) append(text.substring(cursor, m.range.first))
        when {
            m.groups[1] != null -> {
                val label = m.groups[2]?.value.orEmpty()
                val url = m.groups[3]?.value.orEmpty()
                pushStringAnnotation("URL", url)
                pushStyle(SpanStyle(color = linkColor, textDecoration = TextDecoration.Underline, fontWeight = FontWeight.Medium))
                append(label)
                pop()
                pop()
            }
            m.groups[4] != null -> {
                pushStyle(SpanStyle(fontFamily = monoFont, background = codeBg, color = codeColor, fontSize = 11.5.sp))
                append(" ${m.groups[5]?.value.orEmpty()} ")
                pop()
            }
            m.groups[6] != null -> {
                pushStyle(SpanStyle(fontWeight = FontWeight.Bold, fontStyle = FontStyle.Italic))
                append(m.groups[7]?.value.orEmpty())
                pop()
            }
            m.groups[8] != null -> {
                pushStyle(SpanStyle(fontWeight = FontWeight.Bold))
                append(m.groups[9]?.value.orEmpty())
                pop()
            }
            m.groups[10] != null -> {
                pushStyle(SpanStyle(textDecoration = TextDecoration.LineThrough, color = Oryvex.mutedForeground))
                append(m.groups[11]?.value.orEmpty())
                pop()
            }
            m.groups[12] != null -> {
                pushStyle(SpanStyle(fontStyle = FontStyle.Italic))
                append(m.groups[13]?.value.orEmpty())
                pop()
            }
            m.groups[14] != null -> {
                val num = m.groups[15]?.value.orEmpty()
                pushStringAnnotation("URL", "$GITHUB_REPO/issues/$num")
                pushStyle(SpanStyle(color = linkColor, fontWeight = FontWeight.SemiBold))
                append("#$num")
                pop()
                pop()
            }
            m.groups[16] != null -> {
                val user = m.groups[17]?.value.orEmpty()
                pushStringAnnotation("URL", "https://github.com/$user")
                pushStyle(SpanStyle(color = linkColor, fontWeight = FontWeight.Medium))
                append("@$user")
                pop()
                pop()
            }
        }
        cursor = m.range.last + 1
    }
    if (cursor < text.length) append(text.substring(cursor))
}

/**
 * Full GitHub-flavored Markdown renderer for Release Notes and Changelogs.
 * Supports H1-H4, Bold, Italic, Bold Italic, Strikethrough, Inline Code, Fenced Code Blocks
 * (horizontal scroll + monospace), Nested Lists, Checklists, Blockquotes, Tables, Dividers,
 * clickable links & GitHub #PR / @user references, and automatic RTL/LTR directionality.
 */
@Composable
fun MarkdownReleaseNotes(markdown: String, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val mono = GeistMono
    val blocks = remember(markdown) { runCatching { parseMarkdownBlocks(markdown) }.getOrElse { listOf(MdBlock.Paragraph(markdown)) } }

    fun openSafeUrl(url: String) {
        if (!url.startsWith("https://") && !url.startsWith("http://")) return
        runCatching {
            ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    @Composable
    fun RichLine(text: String, style: TextStyle, modifier: Modifier = Modifier) {
        val dir = if (hasRtlChar(text)) LayoutDirection.Rtl else LayoutDirection.Ltr
        val annotated = remember(text, Oryvex.brand) {
            buildInlineMarkdown(text, Oryvex.brand, Oryvex.secondary, Oryvex.foreground, mono)
        }
        CompositionLocalProvider(LocalLayoutDirection provides dir) {
            @Suppress("DEPRECATION")
            ClickableText(
                text = annotated,
                style = style.copy(fontFamily = OryvexUiFont()),
                modifier = modifier,
                onClick = { offset ->
                    annotated.getStringAnnotations("URL", offset, offset).firstOrNull()?.let { openSafeUrl(it.item) }
                },
            )
        }
    }

    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (block in blocks) {
            when (block) {
                is MdBlock.Heading -> {
                    val style = when (block.level) {
                        1 -> MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold, color = Oryvex.foreground)
                        2 -> MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = Oryvex.foreground)
                        3 -> MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold, color = Oryvex.foreground)
                        else -> MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold, color = Oryvex.brand)
                    }
                    RichLine(block.text, style, Modifier.fillMaxWidth().padding(top = 4.dp))
                }
                is MdBlock.Paragraph -> {
                    RichLine(block.text, MaterialTheme.typography.bodySmall.copy(color = Oryvex.foreground.copy(alpha = 0.92f)), Modifier.fillMaxWidth())
                }
                is MdBlock.BulletItem -> {
                    val dir = if (hasRtlChar(block.text)) LayoutDirection.Rtl else LayoutDirection.Ltr
                    CompositionLocalProvider(LocalLayoutDirection provides dir) {
                        Row(
                            Modifier.fillMaxWidth().padding(start = (block.indent * 14).dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Text("•", color = Oryvex.brand, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Bold))
                            RichLine(block.text, MaterialTheme.typography.bodySmall.copy(color = Oryvex.foreground.copy(alpha = 0.92f)), Modifier.weight(1f))
                        }
                    }
                }
                is MdBlock.NumberedItem -> {
                    val dir = if (hasRtlChar(block.text)) LayoutDirection.Rtl else LayoutDirection.Ltr
                    CompositionLocalProvider(LocalLayoutDirection provides dir) {
                        Row(
                            Modifier.fillMaxWidth().padding(start = (block.indent * 14).dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Text(block.number, color = Oryvex.brand, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold))
                            RichLine(block.text, MaterialTheme.typography.bodySmall.copy(color = Oryvex.foreground.copy(alpha = 0.92f)), Modifier.weight(1f))
                        }
                    }
                }
                is MdBlock.CheckItem -> {
                    val dir = if (hasRtlChar(block.text)) LayoutDirection.Rtl else LayoutDirection.Ltr
                    CompositionLocalProvider(LocalLayoutDirection provides dir) {
                        Row(
                            Modifier.fillMaxWidth().padding(start = (block.indent * 14).dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Text(
                                if (block.checked) "☑" else "☐",
                                color = if (block.checked) Oryvex.success else Oryvex.mutedForeground,
                                style = MaterialTheme.typography.bodySmall,
                            )
                            RichLine(block.text, MaterialTheme.typography.bodySmall.copy(color = Oryvex.foreground.copy(alpha = 0.92f)), Modifier.weight(1f))
                        }
                    }
                }
                is MdBlock.Quote -> {
                    val dir = if (hasRtlChar(block.text)) LayoutDirection.Rtl else LayoutDirection.Ltr
                    CompositionLocalProvider(LocalLayoutDirection provides dir) {
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(Oryvex.muted)
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(Modifier.width(3.dp).heightIn(min = 18.dp).background(Oryvex.brand, RoundedCornerShape(2.dp)))
                            RichLine(block.text, MaterialTheme.typography.bodySmall.copy(color = Oryvex.mutedForeground, fontStyle = FontStyle.Italic), Modifier.weight(1f))
                        }
                    }
                }
                is MdBlock.CodeBlock -> {
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(Oryvex.background)
                                .border(1.dp, Oryvex.border, RoundedCornerShape(10.dp))
                                .horizontalScroll(rememberScrollState())
                                .padding(10.dp),
                        ) {
                            Text(
                                block.code,
                                style = MaterialTheme.typography.bodySmall.copy(
                                    fontFamily = GeistMono,
                                    fontSize = 11.5.sp,
                                    lineHeight = 17.sp,
                                    color = Oryvex.foreground,
                                ),
                            )
                        }
                    }
                }
                is MdBlock.Table -> {
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .border(1.dp, Oryvex.border, RoundedCornerShape(10.dp))
                            .horizontalScroll(rememberScrollState()),
                    ) {
                        Column {
                            Row(Modifier.background(Oryvex.secondary).padding(vertical = 6.dp, horizontal = 8.dp)) {
                                block.headers.forEach { h ->
                                    Text(
                                        h,
                                        modifier = Modifier.widthIn(min = 84.dp).padding(horizontal = 6.dp),
                                        style = MaterialTheme.typography.labelSmall.copy(fontFamily = OryvexUiFont(), fontWeight = FontWeight.Bold, color = Oryvex.foreground),
                                    )
                                }
                            }
                            block.rows.forEachIndexed { idx, row ->
                                HorizontalDivider(color = Oryvex.border)
                                Row(Modifier.background(if (idx % 2 == 0) Oryvex.card else Oryvex.muted).padding(vertical = 6.dp, horizontal = 8.dp)) {
                                    for (c in block.headers.indices) {
                                        val cell = row.getOrElse(c) { "" }
                                        RichLine(
                                            cell,
                                            MaterialTheme.typography.bodySmall.copy(fontSize = 11.5.sp, color = Oryvex.foreground.copy(alpha = 0.9f)),
                                            Modifier.widthIn(min = 84.dp).padding(horizontal = 6.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                MdBlock.Divider -> HorizontalDivider(color = Oryvex.border, modifier = Modifier.padding(vertical = 4.dp))
            }
        }
    }
}
