//! Linear-UI rendering adapted from `auto-ai-cli/src/linear/render.rs`
//! and `auto-shell/ash/ash/src/frontend/tail_chat.rs` (thinking fold metrics).

use std::io;
use std::time::Duration;

use crossterm::terminal::{BeginSynchronizedUpdate, EndSynchronizedUpdate};
use crossterm::{execute, queue};
use ratatui::backend::CrosstermBackend;
use ratatui::layout::{Constraint, Direction, Layout, Position};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::Paragraph;
use ratatui::Terminal;
use unicode_width::{UnicodeWidthChar, UnicodeWidthStr};

/// tip(1) + status(1) + preview(<=8) + editor(3) + help(1) = 14 rows.
pub const TAIL_HEIGHT: u16 = 14;
pub const POLL_MS: Duration = Duration::from_millis(33);

pub type LinearTerminal = Terminal<CrosstermBackend<io::Stdout>>;

fn dim() -> Style {
    Style::default().fg(Color::DarkGray)
}

fn dim_italic() -> Style {
    Style::default()
        .fg(Color::DarkGray)
        .add_modifier(Modifier::ITALIC)
}

/// Format character count for folded thinking line (from `auto-shell/tail_chat.rs`).
pub fn fmt_chars(n: usize) -> String {
    if n >= 1000 {
        format!("{:.1}k", n as f64 / 1000.0)
    } else {
        format!("{n}")
    }
}

pub fn user_lines(text: &str, marker: &str) -> Vec<Line<'static>> {
    let mut out = vec![Line::raw(String::new())];
    let marker_w = marker.width();
    for (i, l) in text.lines().enumerate() {
        let p = if i == 0 {
            marker.to_string()
        } else {
            " ".repeat(marker_w)
        };
        out.push(Line::styled(
            format!("{p}{l}"),
            Style::default()
                .fg(Color::Cyan)
                .add_modifier(Modifier::BOLD),
        ));
    }
    out
}

pub fn thinking_lines(text: &str) -> Vec<Line<'static>> {
    let mut out = vec![Line::raw(String::new())];
    let n = text.chars().count();
    out.push(Line::from(vec![
        Span::styled("·· ", dim()),
        Span::styled(format!("思考 ({} 字)", fmt_chars(n)), dim_italic()),
    ]));
    out.push(Line::raw(String::new()));
    for l in text.lines() {
        out.push(Line::styled(format!("  {l}"), dim()));
    }
    out
}

pub fn answer_lines(text: &str) -> Vec<Line<'static>> {
    let mut out = vec![Line::raw(String::new())];
    out.push(Line::from(vec![
        Span::styled("* ", Style::default().fg(Color::Green)),
        Span::styled(
            "回答",
            Style::default()
                .fg(Color::Green)
                .add_modifier(Modifier::BOLD),
        ),
    ]));
    out.push(Line::raw(String::new()));
    for l in crate::markdown::render_lines(text) {
        let mut line = l;
        line.spans.insert(0, Span::raw("  "));
        out.push(line);
    }
    out
}

pub fn tool_line(tool: &str, status: &str, summary: &str) -> Vec<Line<'static>> {
    let color = match status {
        "error" => Color::Red,
        "completed" => Color::Green,
        _ => Color::Yellow,
    };
    vec![Line::from(vec![
        Span::styled("  [", dim()),
        Span::styled(tool.to_string(), Style::default().fg(color)),
        Span::styled("] ", dim()),
        Span::styled(summary.to_string(), dim()),
    ])]
}

pub fn error_lines(msg: &str) -> Vec<Line<'static>> {
    vec![
        Line::raw(String::new()),
        Line::styled(format!("dsh: {msg}"), Style::default().fg(Color::Red)),
    ]
}

/// CJK-width-aware wrapper so `Terminal::insert_before` never clips wide text.
pub fn wrap_lines(lines: Vec<Line<'static>>, max_cols: usize) -> Vec<Line<'static>> {
    let width = max_cols.max(8);
    let mut out: Vec<Line<'static>> = Vec::with_capacity(lines.len());
    for line in lines {
        if line.spans.is_empty() {
            out.push(line);
            continue;
        }
        let total_w: usize = line
            .spans
            .iter()
            .map(|s| s.content.width())
            .sum();
        if total_w <= width {
            out.push(line);
            continue;
        }
        let mut cur_spans: Vec<Span<'static>> = Vec::new();
        let mut cur_w = 0usize;
        for span in line.spans {
            let style = span.style;
            let mut buf = String::new();
            for ch in span.content.chars() {
                let cw = ch.width().unwrap_or(0);
                if cur_w + cw > width && (cur_w > 0 || !buf.is_empty()) {
                    if !buf.is_empty() {
                        cur_spans.push(Span::styled(std::mem::take(&mut buf), style));
                    }
                    out.push(Line::from(std::mem::take(&mut cur_spans)));
                    cur_w = 0;
                }
                buf.push(ch);
                cur_w += cw;
            }
            if !buf.is_empty() {
                cur_spans.push(Span::styled(buf, style));
            }
        }
        if !cur_spans.is_empty() {
            out.push(Line::from(cur_spans));
        }
    }
    out
}

fn build_preview(s: &super::LinearState, max_rows: usize) -> Vec<Line<'static>> {
    if max_rows == 0 || !s.is_streaming {
        return Vec::new();
    }
    let mut buf: Vec<Line<'static>> = Vec::new();
    if !s.active_thinking.is_empty() {
        for l in s.active_thinking.lines() {
            buf.push(Line::styled(format!("·· {l}"), dim()));
        }
    }
    if !s.active_answer.is_empty() {
        for l in s.active_answer.lines() {
            buf.push(Line::raw(format!("  {l}")));
        }
    }
    if let Some(ref tool) = s.running_tool {
        buf.push(Line::styled(
            format!("  [运行中] {tool}"),
            Style::default().fg(Color::Yellow),
        ));
    }
    if buf.len() > max_rows {
        buf.split_off(buf.len() - max_rows)
    } else {
        buf
    }
}

pub fn draw_tail(term: &mut LinearTerminal, s: &super::LinearState) {
    let mut stdout = io::stdout();
    let _ = queue!(stdout, BeginSynchronizedUpdate);
    let mut editor_area = ratatui::layout::Rect::default();
    let _ = term.draw(|f| {
        let editor_rows: u16 = match s.input.lines().len() {
            0 | 1 => 3,
            n => (2 + n as u16).min(8),
        };
        let chunks = Layout::default()
            .direction(Direction::Vertical)
            .constraints([
                Constraint::Length(1),           // tip
                Constraint::Length(1),           // status
                Constraint::Min(1),              // active preview
                Constraint::Length(editor_rows), // editor
                Constraint::Length(1),           // help
            ])
            .split(f.area());

        let tip_style = if s.tip.is_empty() {
            dim()
        } else {
            Style::default().fg(Color::Yellow)
        };
        f.render_widget(Paragraph::new(s.tip.clone()).style(tip_style), chunks[0]);

        let status = if s.is_streaming {
            format!(
                "dsh │ {} │ {} │ turn {} · {} tok │ *{} streaming",
                s.model,
                s.session_id,
                s.turn,
                s.total_tokens,
                s.spinner_str()
            )
        } else {
            format!("dsh │ {} │ {} │ {} tok", s.model, s.session_id, s.total_tokens)
        };
        let status_color = if s.is_streaming {
            Color::Yellow
        } else {
            Color::DarkGray
        };
        f.render_widget(
            Paragraph::new(status).style(Style::default().fg(status_color)),
            chunks[1],
        );

        let preview = build_preview(s, chunks[2].height as usize);
        if !preview.is_empty() {
            f.render_widget(Paragraph::new(preview), chunks[2]);
        }

        f.render_widget(&s.input, chunks[3]);
        editor_area = chunks[3];

        let help = if s.is_streaming {
            "Esc=取消 │ Ctrl-C=再按退出"
        } else {
            "Enter=发送 │ Shift/Ctrl+Enter=换行 │ ↑↓=历史 │ /help · /clear · /session · /exit"
        };
        f.render_widget(Paragraph::new(help).style(dim()), chunks[4]);
    });
    let _ = execute!(io::stdout(), EndSynchronizedUpdate);

    let show_hw = std::env::var("DSH_HARDWARE_CURSOR")
        .map(|v| v == "1")
        .unwrap_or(false);
    if !show_hw {
        let _ = execute!(io::stdout(), crossterm::cursor::Hide);
        return;
    }
    let (row, col) = s.input.cursor();
    let line = s.input.lines().get(row).map(|l| l.as_str()).unwrap_or("");
    let disp_col: usize = line.chars().take(col).map(|c| c.width().unwrap_or(0)).sum();
    let x = (editor_area.x + 2 + disp_col as u16).min(editor_area.right().saturating_sub(1));
    let y = editor_area.y + 1 + row as u16;
    let _ = term.set_cursor_position(Position::new(x, y));
    let _ = term.show_cursor();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wrap_lines_handles_cjk_width() {
        let lines = vec![Line::raw("你好世界你好世界你好")];
        let wrapped = wrap_lines(lines, 10);
        assert!(wrapped.len() >= 2);
        for l in &wrapped {
            let w: usize = l.spans.iter().map(|s| s.content.width()).sum();
            assert!(w <= 10, "wrapped line too wide: {w}");
        }
    }

    #[test]
    fn thinking_and_answer_builders_work() {
        let tl = thinking_lines("分析问题\n验证假设");
        assert!(tl.len() >= 4);
        assert!(tl[1].to_string().contains("思考"));
        let al = answer_lines("完成 **全部** 任务");
        assert!(al.len() >= 3);
        assert!(al[1].to_string().contains("回答"));
        assert_eq!(fmt_chars(42), "42");
        assert_eq!(fmt_chars(1500), "1.5k");
    }
}
