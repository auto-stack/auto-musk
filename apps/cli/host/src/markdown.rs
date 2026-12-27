//! Markdown rendering for the linear CLI TUI (adapted from
//! `D:/autostack/auto-ai/crates/auto-ai-cli/src/markdown.rs`).
//!
//! Converts `tui_markdown` (`ratatui-core 0.1`) styled lines into this crate's
//! `ratatui 0.29` lines once at commit time.

use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};

pub fn render_lines(md: &str) -> Vec<Line<'static>> {
    let text = tui_markdown::from_str(md);
    text.lines.iter().map(convert_line).collect()
}

fn convert_line(line: &ratatui_core::text::Line) -> Line<'static> {
    let spans: Vec<Span<'static>> = line.spans.iter().map(convert_span).collect();
    let mut out = Line::from(spans);
    out.style = convert_style(&line.style);
    out
}

fn convert_span(span: &ratatui_core::text::Span) -> Span<'static> {
    Span::styled(span.content.to_string(), convert_style(&span.style))
}

fn convert_style(src: &ratatui_core::style::Style) -> Style {
    let mut out = Style::default();
    if let Some(fg) = src.fg {
        out = out.fg(convert_color(fg));
    }
    if let Some(bg) = src.bg {
        out = out.bg(convert_color(bg));
    }
    if !src.add_modifier.is_empty() {
        out = out.add_modifier(convert_modifier(src.add_modifier));
    }
    out
}

fn convert_color(c: ratatui_core::style::Color) -> Color {
    use ratatui_core::style::Color as C;
    match c {
        C::Reset => Color::Reset,
        C::Black => Color::Black,
        C::Red => Color::Red,
        C::Green => Color::Green,
        C::Yellow => Color::Yellow,
        C::Blue => Color::Blue,
        C::Magenta => Color::Magenta,
        C::Cyan => Color::Cyan,
        C::Gray => Color::Gray,
        C::DarkGray => Color::DarkGray,
        C::LightRed => Color::LightRed,
        C::LightGreen => Color::LightGreen,
        C::LightYellow => Color::LightYellow,
        C::LightBlue => Color::LightBlue,
        C::LightMagenta => Color::LightMagenta,
        C::LightCyan => Color::LightCyan,
        C::White => Color::White,
        C::Rgb(r, g, b) => Color::Rgb(r, g, b),
        C::Indexed(i) => Color::Indexed(i),
    }
}

fn convert_modifier(m: ratatui_core::style::Modifier) -> Modifier {
    let mut out = Modifier::empty();
    use ratatui_core::style::Modifier as M;
    if m.contains(M::BOLD) {
        out |= Modifier::BOLD;
    }
    if m.contains(M::DIM) {
        out |= Modifier::DIM;
    }
    if m.contains(M::ITALIC) {
        out |= Modifier::ITALIC;
    }
    if m.contains(M::UNDERLINED) {
        out |= Modifier::UNDERLINED;
    }
    if m.contains(M::SLOW_BLINK) {
        out |= Modifier::SLOW_BLINK;
    }
    if m.contains(M::RAPID_BLINK) {
        out |= Modifier::RAPID_BLINK;
    }
    if m.contains(M::REVERSED) {
        out |= Modifier::REVERSED;
    }
    if m.contains(M::HIDDEN) {
        out |= Modifier::HIDDEN;
    }
    if m.contains(M::CROSSED_OUT) {
        out |= Modifier::CROSSED_OUT;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_basic_markdown() {
        let lines = render_lines("# Title\n\nHello **world** and `code`.");
        assert!(!lines.is_empty());
        let plain: String = lines
            .iter()
            .map(|l| l.spans.iter().map(|s| s.content.as_ref()).collect::<String>())
            .collect::<Vec<_>>()
            .join("\n");
        assert!(plain.contains("Title"));
        assert!(plain.contains("world"));
        assert!(plain.contains("code"));
    }
}
