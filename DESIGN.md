---
version: alpha
name: "PornGo"
description: "Win 8.1 inspired flat tile workspace for a single-screen Windows video downloader"
colors:
  progress-error-fill: "#e05a6d"
  canvas: "#21194d"
  canvas-deep: "#18123c"
  blue: "#076aa8"
  violet: "#6532a8"
  teal: "#006f6b"
  magenta: "#8e2c62"
  orange: "#bc4314"
  download-blue: "#2952a3"
  amber: "#f4a619"
  white: "#ffffff"
  light-control-surface: "var(--white)"
  muted: "#d4d1e6"
  focus: "#fff06a"
  notice-info-text: "#1d1533"
  notice-info-surface: "#d8e6ff"
  subtle-action-fill: "#ffffff24"
  control-text: "#2e2051"
  disabled-text: "#2e3852"
  disabled-surface: "#b7c2d6"
  outline-border: "#ffffffaa"
  divider-subtle: "#ffffff33"
  divider: "#ffffff55"
  account-divider: "#ffffff66"
  queue-divider: "#ffffff45"
  resource-text: "#e5d7fa"
  account-text: "#fce3ef"
  progress-text: "#e2e9ff"
  failed-surface: "#6e2d3f"
  dialog-surface: "#2c245e"
  notice-error-surface: "#c42b3c"
  notice-success-surface: "#1d7a46"
  session-neutral: "#938aaf"
  danger-surface: "#b82235"
  destination-field-surface: "#005b58"
  thumbnail-surface: "#3f1c78"
  history-row-surface: "#0002"
  download-disabled-surface: "#3d3363"
  download-disabled-text: "#bdb5d4"
  download-disabled-border: "#ffffff26"
  header-action-surface: "#5b4ab4"
  header-disabled-surface: "#31285c"
  header-disabled-text: "#a49cc9"
  dialog-border: "#ffffff38"
  session-verified: "#2ee68a"
  session-verified-text: "#d9ffe9"
  resource-kicker: "#f0e4ff"
  light-disabled-fill: "#ffffff28"
  light-disabled-text: "#ffffffb8"
  light-disabled-border: "#ffffff30"
  text-button-disabled: "#ffffff80"
  section-description: "#e7e8f4"
  cancelled-fill: "#ffffff70"
  cancelled-text: "#d1d9f1"
  progress-highlight: "#ffdf70"
typography:
  display:
    fontFamily: "Segoe UI, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
  body:
    fontFamily: "Segoe UI, Microsoft YaHei UI, Microsoft YaHei, sans-serif"
rounded:
  DEFAULT: "0px"
spacing:
  tile-gap: "10px"
  workspace-max-width: "1180px"
  page-gutter: "clamp(22px, 3vw, 38px)"
  titlebar-height: "54px"
  header-height: "var(--titlebar-height)"
components:
  tile:
    radius: "0px"
  button:
    radius: "0px"
  dialog:
    radius: "0px"
---

# PornGo Design System

## Overview

### Creative North Star

The Windows 8.1 Start screen: large type, edge-to-edge saturated tiles, and motion that makes real activity legible. PornGo is a Chinese-language Windows desktop tool for people saving permitted videos. The one screen moves from link to content to destination to download progress.

### Product context and register

- **Audience and job:** Windows users paste a supported Pornhub URL, check the parsed content, and download to a chosen folder.
- **Locale and scene:** Simplified Chinese in a desktop Electron window. English appears only in small visual tile labels and the product name.
- **Register:** Product. The interface is expressive at the tile level and restrained inside fields, metadata, and progress details.
- **Signature:** The amber live tile cycles through the three supported content types; adjacent operation tiles react to state changes.
- **Anti-references:** Soft rounded cards, pink gradients, floating shadows, decorative glass, and motion that obscures a task.
- **Token mapping:** This file records the approved visual values. The matching CSS custom properties in `src/styles.css` are the single runtime token owner. Component rules consume those variables. Update both together when the system changes.

## Colors

The deep violet canvas frames flat colored work tiles. Blue means entering a link, violet means parsed content, teal means destination, magenta means account, download blue means concurrency settings and progress, and orange is the download action. The live tile uses amber. Information notices use a pale blue surface with dark text. Green and red notices carry success and error messages in white. Yellow marks keyboard focus.

The round session dot stays static. Green marks a verified or recently verified login, with pale mint text on the account tile. A neutral dot accompanies saved but unverified data, an explicit signed-out result, an empty session, or a status read error. The accompanying text distinguishes these states.

## Typography

Segoe UI supplies the light Windows-style display headings; Microsoft YaHei UI and Microsoft YaHei keep Chinese text legible on Windows. Large headings use a light weight. Controls and status use regular or semibold weights. Small English tile labels are supplemental and never carry the only meaning.

## Layout

The draggable 54px titlebar spans the window above the scrolling workspace. The scroll track runs along the window’s right edge below the close button. The workspace centers the two columns within 1180px including gutters and divides them in a 3:2 ratio with a 10px tile gap. Rows align to the top. At the default 1060 × 780 and minimum 980 × 780 sizes, the download button fits in the first screen for an idle workspace or a parsed video with a single-line notice. After parsing, the introductory panel gives way to the content and quality controls, and the three workflow tiles use 10px vertical padding.

Live video rows place the title, speed, and time remaining on one line when their content fits. The timing metrics move below the title in narrow cards. Download history and failed items appear below the work and status columns, sharing the row when both have enough space. Long lists scroll within their tiles, and long titles, paths, and messages wrap. At narrower viewports the account and progress tiles move below the workflow and stack when the available width can no longer fit both.

The compact download-concurrency tile appears after parsing in the space released by the introduction. Its two native selectors independently control fragment concurrency for one video and video concurrency for batches. Both default to one connection or worker so comparisons begin from the original behavior. The video selector is disabled for a single video; the fragment selector remains available for every content type.

Below 641 CSS pixels, a divider separates the two-row titlebar from the workspace. At 560 CSS pixels and below, the introduction title scales between 30px and 36px, and the folder button spans its column. Concurrency labels leave room for the selector’s keyboard focus ring.

## Elevation & Depth

Static tiles use color and placement to establish hierarchy. Only the modal dialog casts a shadow. In Windows contrast themes, tiles, fields, buttons and dialogs have explicit system-color borders. The play mark uses CanvasText, confirmed session dots use Highlight, and invalid fields have a double bottom border. Disabled field and button borders use GrayText.

## Shapes

Tiles, controls, media frames, and dialog edges are square. The only round shapes are rotating busy dots and the tiny session status mark, whose geometry conveys activity.

## Components

### Foundational visual states

Buttons show hover brightness, pressed scale, visible keyboard focus, distinct disabled treatments, and rotating busy feedback. Form errors include text and an invalid input marker. Notices have app-owned success, information, and error treatments with live announcements. Progress remains textual beside the bar.

### Buttons and actions

White buttons are local tile actions. Disabled light buttons use a translucent white fill, border and label over their tile. Disabled native fields keep a solid light background. The header action uses violet, with muted lavender text on deep violet when disabled. Disabled text actions use half-white regular-weight labels. The semibold orange full-width button starts downloading. Its disabled state uses a muted violet fill, light label and fine border. Session clearing uses a separate confirmation dialog with explicit action labels and initial focus on the safe action.

### Navigation and data display

This release is a single-screen workflow. The numbered tiles reflect its real sequence: link, content, save location. Account and progress are supporting status tiles.

### Forms and overlays

The workspace opens a full-width status banner above both columns. A one-line banner is 40px tall with a 16px status icon and a 32px dismiss target. Information, success, and error each have a distinct symbol. Errors use an assertive announcement. The hidden live region stays outside the grid flow.

An unsuccessful parse marks the URL field with an amber underline and associates its error text with the field. Editing or resubmitting clears the mark. A rejected download directory receives the same underline until the user chooses a directory or submits again. Retrying an earlier batch uses that batch's saved directory.

The account tile and titlebar both open the embedded login window and share busy, disabled, and open-window states. The two destructive text actions in the account tile have a bottom border when enabled. Filling credentials and refreshing their status use plain text buttons.

The URL input has a visible clear control when populated. The quality selector keeps its native Windows popup because this desktop application accepts platform-owned option geometry. The app-owned session dialog uses the native HTML dialog's focus containment and Escape behavior, styled with a deep violet surface and a fine light border.

### Iconography

Simple text glyphs and geometric marks support labels; they do not replace action names. Icons stay visually aligned in square fields.

### Motion

Startup shows the workspace as soon as its first frame is ready, with a brief slide that keeps the tiles visible throughout. The live tile cycles calmly between supported content types. Busy actions spin until their operation ends. The running download icon pulses from white to pale yellow. Cancelled progress uses a translucent white track and fill with a muted percentage. All motion stops under `prefers-reduced-motion`.

### Content and data visualization

Use direct Chinese verbs and useful status text. The download percentage is shown as a number and in a labeled progress bar. Failures say which action failed and preserve a retry path.

Keep the active task's cancel action above the waiting queue. Show retry and partial progress in amber. Failed starts and downloads share a red status label, with a smaller percentage when progress is zero. Starting the next idle task clears the previous result.

Queue titles lead their indented item lists. In history, square status badges and disclosure arrows share a column, while each title wraps separately. Expanded items show flat progress bars and individual errors. Keep distinct task errors and cancellation reasons at task level.

Performer and retry selections use native checkboxes with a square white outline and a dark check or dash on amber. Windows forced colors uses the system checkbox. Pending retry rows dim and keep an explicit queue status. A divider separates each failure batch, and its white action retries the selected items. Show the select-all control for batches with at least two failed items. When it disappears, move keyboard focus to an available item or to the progress status.

## Do's and Don'ts

- **Do:** Keep all new workflow surfaces in the flat tile language and update CSS tokens with this document.
- **Do:** Pair every animated state with a stable text status.
- **Don't:** Bring back rounded floating cards or gradients.
- **Don't:** Use rapid flashing, looping movement on primary task content, or color as the only status signal.
