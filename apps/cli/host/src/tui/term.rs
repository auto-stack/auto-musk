//! Linear-UI terminal lifecycle adapted from
//! `D:/autostack/auto-ai/crates/auto-ai-cli/src/linear/term.rs`.
//!
//! Main-screen rendering: no alternate screen, no mouse capture. History lives
//! in the terminal's native scrollback; a fixed-height inline viewport is the
//! dynamic tail, and `insert_before` permanently commits completed blocks.

use std::io;

use crossterm::terminal::{
    disable_raw_mode, enable_raw_mode, BeginSynchronizedUpdate, EndSynchronizedUpdate,
};
use crossterm::{execute, queue};
use ratatui::backend::CrosstermBackend;
use ratatui::buffer::Buffer;
use ratatui::layout::{Position, Rect};
use ratatui::text::{Line, Text};
use ratatui::widgets::{Paragraph, Widget};
use ratatui::{Terminal, TerminalOptions, Viewport};
use unicode_width::UnicodeWidthStr;

use super::render::{wrap_lines, TAIL_HEIGHT};

/// Blank continuation cells of wide CJK glyphs before `insert_before` writes
/// raw cells straight to the backend (otherwise every CJK char gets a stray
/// space printed over its right half). Trailing padding stays as real spaces.
pub fn sanitize_commit_buffer(buf: &mut Buffer) {
    for y in 0..buf.area.height {
        let mut x: u16 = 0;
        while x < buf.area.width {
            let w = buf
                .cell(Position::new(x, y))
                .map(|c| c.symbol().width())
                .unwrap_or(1)
                .max(1) as u16;
            for k in 1..w {
                if let Some(c) = buf.cell_mut(Position::new(x + k, y)) {
                    c.set_symbol("");
                }
            }
            x += w;
        }
    }
}

pub struct LinearTerm {
    pub terminal: Terminal<CrosstermBackend<io::Stdout>>,
}

impl LinearTerm {
    pub fn new() -> Result<Self, String> {
        enable_raw_mode().map_err(|e| format!("raw mode: {e}"))?;
        let backend = CrosstermBackend::new(io::stdout());
        let terminal = Terminal::with_options(
            backend,
            TerminalOptions {
                viewport: Viewport::Inline(TAIL_HEIGHT),
            },
        )
        .map_err(|e| format!("terminal: {e}"))?;
        Ok(Self { terminal })
    }

    pub fn commit(&mut self, lines: Vec<Line<'static>>) -> Result<(), String> {
        if lines.is_empty() {
            return Ok(());
        }
        let (cols, _) = crossterm::terminal::size().map_err(|e| e.to_string())?;
        let text = Text::from(wrap_lines(lines, cols as usize));
        let height = text.lines.len() as u16;
        let mut stdout = io::stdout();
        queue!(stdout, BeginSynchronizedUpdate).map_err(|e| e.to_string())?;
        self.terminal
            .insert_before(height, move |buf| {
                let area = Rect::new(0, 0, buf.area.width, height);
                Paragraph::new(text).render(area, buf);
                sanitize_commit_buffer(buf);
            })
            .map_err(|e| format!("commit: {e}"))?;
        execute!(stdout, EndSynchronizedUpdate).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn clear_screen(&mut self) -> Result<(), String> {
        execute!(
            io::stdout(),
            crossterm::terminal::Clear(crossterm::terminal::ClearType::Purge),
            crossterm::terminal::Clear(crossterm::terminal::ClearType::All),
        )
        .map_err(|e| e.to_string())?;
        let backend = CrosstermBackend::new(io::stdout());
        self.terminal = Terminal::with_options(
            backend,
            TerminalOptions {
                viewport: Viewport::Inline(TAIL_HEIGHT),
            },
        )
        .map_err(|e| format!("re-anchor: {e}"))?;
        Ok(())
    }

    pub fn restore(self) {
        let _ = disable_raw_mode();
        let _ = execute!(io::stdout(), crossterm::cursor::Show);
    }
}

pub fn install_panic_hook() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let _ = disable_raw_mode();
        let _ = execute!(io::stdout(), crossterm::cursor::Show);
        default_hook(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::*;
    use ratatui::style::Style;

    #[test]
    fn sanitize_blanks_wide_continuations_keeps_padding() {
        let area = Rect::new(0, 0, 10, 1);
        let mut buf = Buffer::empty(area);
        Paragraph::new("你好a")
            .style(Style::default())
            .render(area, &mut buf);
        sanitize_commit_buffer(&mut buf);
        assert_eq!(buf.cell(Position::new(0, 0)).unwrap().symbol(), "你");
        assert_eq!(buf.cell(Position::new(1, 0)).unwrap().symbol(), "");
        assert_eq!(buf.cell(Position::new(2, 0)).unwrap().symbol(), "好");
        assert_eq!(buf.cell(Position::new(3, 0)).unwrap().symbol(), "");
        assert_eq!(buf.cell(Position::new(4, 0)).unwrap().symbol(), "a");
        for x in 5..10 {
            assert_eq!(buf.cell(Position::new(x, 0)).unwrap().symbol(), " ");
        }
    }
}
