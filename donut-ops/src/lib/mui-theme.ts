import { createTheme, type PaletteMode } from "@mui/material/styles";

const FONT_FAMILY = [
  "var(--font-thai)",
  "var(--font-latin)",
  '"IBM Plex Sans Thai"',
  '"Inter"',
  "system-ui",
  "sans-serif",
].join(", ");

export function createAppTheme(mode: PaletteMode) {
  const isDark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? "hsl(217, 91%, 62%)" : "hsl(221, 83%, 53%)",
        contrastText: isDark ? "hsl(222, 30%, 8%)" : "#ffffff",
      },
      secondary: {
        main: isDark ? "hsl(222, 14%, 17%)" : "hsl(220, 14%, 93%)",
        contrastText: isDark ? "hsl(210, 20%, 96%)" : "hsl(222, 35%, 18%)",
      },
      error: {
        main: isDark ? "hsl(0, 74%, 60%)" : "hsl(0, 78%, 54%)",
        contrastText: "#ffffff",
      },
      success: {
        main: isDark ? "hsl(152, 55%, 48%)" : "hsl(152, 62%, 36%)",
        contrastText: isDark ? "hsl(222, 30%, 8%)" : "#ffffff",
      },
      warning: {
        main: isDark ? "hsl(38, 92%, 56%)" : "hsl(38, 92%, 46%)",
        contrastText: isDark ? "hsl(222, 30%, 8%)" : "#ffffff",
      },
      background: {
        default: isDark ? "hsl(222, 18%, 8%)" : "hsl(220, 14%, 96%)",
        paper: isDark ? "hsl(222, 16%, 12%)" : "#ffffff",
      },
      text: {
        primary: isDark ? "hsl(210, 20%, 96%)" : "hsl(222, 47%, 11%)",
        secondary: isDark ? "hsl(215, 14%, 64%)" : "hsl(220, 9%, 46%)",
      },
      divider: isDark ? "hsl(222, 14%, 19%)" : "hsl(220, 13%, 91%)",
    },
    shape: {
      borderRadius: 12,
    },
    typography: {
      fontFamily: FONT_FAMILY,
      button: {
        textTransform: "none",
        fontWeight: 500,
      },
      h1: {
        fontSize: "1.5rem",
        lineHeight: "2rem",
        fontWeight: 600,
      },
    },
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 12,
            gap: 8,
          },
        },
      },
      MuiCard: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            borderRadius: 16,
            border: isDark
              ? "1px solid hsla(222, 14%, 19%, 0.5)"
              : "1px solid transparent",
            boxShadow: isDark ? "none" : "0 1px 3px rgba(15, 23, 42, 0.04)",
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            fontVariantNumeric: "tabular-nums",
            borderColor: isDark ? "hsl(222, 14%, 19%)" : "hsl(220, 13%, 91%)",
          },
          head: {
            fontSize: "0.75rem",
            fontWeight: 500,
            whiteSpace: "nowrap",
            color: isDark ? "hsl(215, 14%, 64%)" : "hsl(220, 9%, 46%)",
          },
        },
      },
    },
  });
}
