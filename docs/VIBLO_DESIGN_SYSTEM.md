# Viblo Design System Audit & UI Standardization

This document serves as the single source of truth for the visual style and design language of **RankingStudio**, inspired by the **Viblo** web reference client. It provides standard specifications for spacing, typography, component styling, forms, buttons, layout structures, and future UI rules to ensure consistency and production-grade polish.

---

## 1. Overall Layout Architecture

The Viblo interface employs a professional desktop-first content creation layout, structured around three primary visual zones:

```mermaid
graph TD
    A[Main Layout Shell] --> B[Left panel: Composition list / slots]
    A --> C[Center Panel: Glassmorphism Live Preview]
    A --> D[Right panel: Tabbed settings dashboard]
```

### Layout Specifications
*   **Application Shell:** A flex-based viewport wrapper (`h-screen overflow-hidden`) with a fixed main navigation header.
*   **Header Height:** Fixed at `64px` (`h-16`) to contain navigation icons, project status pill badges, and primary action buttons.
*   **Sidebar Widths:** Left side slot panel uses a fixed-fluid width between `320px` and `380px` (`w-80` to `w-96`) depending on display width.
*   **Settings Panel (Right):** Takes a similar layout footprint as the left panel (`w-80` to `w-96`).
*   **Preview Area (Center):** Auto-scaling flex center container (`flex-1`) that dynamically calculates scale based on available container viewport size, centering the phone preview frame.
*   **Grid Layout:** Standard 12-column grid (`grid grid-cols-12 gap-6`) for larger displays, breaking into a stacked single-column layout on responsive viewports.
*   **Flex Usage:** Heavy usage of `d-flex align-items-center justify-content-between` to center badge icons, text labels, and form input controls.
*   **Responsive Layout Strategy:** Layout panels collapse to drawer triggers on tablets, stacking vertically on mobile displays.
*   **Overflow Handling:** The layout shell enforces `overflow-hidden` at the root. Scroll events are isolated to the left slots panel and the right settings tabs using `overflow-y-auto`.

---

## 2. Design Tokens

Design tokens act as the visual contract defining all layout rules, border shapes, shadow definitions, and animations:

| Token Category | Token Variable | Value | Description |
| :--- | :--- | :--- | :--- |
| **Spacing Base** | `--content-padding` | `1.25rem` (20px) | Standard grid boundary spacing |
| **Spacing Base** | `--inline-spacing` | `0.5rem` (8px) | Normal spacing between inline blocks |
| **Typography Font** | `--font-family` | `"Inter var", sans-serif` | Clean legibility on high-DPI displays |
| **Typography Features**| `--font-feature-settings` | `"cv02", "cv03", "cv04", "cv11"` | Detailed text character settings |
| **Border Radius** | `--border-radius` | `6px` | Standard button and small input radius |
| **Border Radius Card** | `--border-radius-card` | `8px` | Card wrapper radius |
| **Border Radius Input**| `--border-radius-input`| `10px` | Standard custom input wrapper radius |
| **Focus Ring Glow** | `--focus-ring` | `0 0 0 0.2rem #bfdbfe` | Glow ring offset for focused items |
| **Overlay Mask** | `--maskbg` | `rgba(0, 0, 0, 0.4)` | Backdrop shadow overlay |
| **Transitions** | `duration-standard` | `200ms` | Standard hover transition duration |
| **Transitions** | `ease-standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | Default ease-in-out easing |

---

## 3. Typography System

The typography scale is optimized for dense content-heavy dashboards, emphasizing clean visual weight contrast over large letter forms:

*   **Primary Font Family:** `"Inter var"`, `Inter`, `-apple-system`, `BlinkMacSystemFont`, `sans-serif`.
*   **Heading Hierarchy:**
    *   `h1` (Page Headers): `font-size: 20px`, `font-weight: 700`, `line-height: 1.2`.
    *   `h2` (Section Headers): `font-size: 16px`, `font-weight: 600`, `line-height: 1.25`.
    *   `h3` (Component Titles): `font-size: 14px`, `font-weight: 600`, `line-height: 1.3`.
*   **Body Copy:**
    *   `body-base`: `font-size: 13px`, `font-weight: 400`, `line-height: 1.4`.
    *   `body-small` / `labels`: `font-size: 11px`, `font-weight: 500`, `line-height: 1.4`.
    *   `captions`: `font-size: 10px`, `font-weight: 500`, `color: var(--text-color-secondary)`.
*   **Line Heights:** Globally standard at `1.25` for headers, `1.4` for description block parameters.
*   **Letter Spacing:** Standard for body; headers use `tracking-wide` (`0.025em`) to balance capitalized labels.

---

## 4. Spacing System

Unified spacing prevents random layouts. Spacing follows a predictable 4px multiplier scale:

### Spacing Scale Table
| Step | Rem Value | Pixel Value | Typical Application |
| :--- | :--- | :--- | :--- |
| **1** | `0.25rem` | 4px | Small item spacing, badge text padding |
| **2** | `0.5rem` | 8px | Dropdown padding, slot card margins |
| **3** | `0.75rem` | 12px | Flex row gap offsets, input field padding |
| **4** | `1.0rem` | 16px | Inner card padding, timeline container top |
| **5** | `1.25rem` | 20px | Outer content paddings, column spacing |
| **6** | `1.5rem` | 24px | Section margins |

### Rhythm Rules
*   **Cards:** Use `p-4` (`padding: 16px`) for primary cards.
*   **List Items:** Slots list items use `space-y-3` (`12px`) vertical gap separation.
*   **Gaps:** Use `gap-3` for flex layouts combining text label + input element.

---

## 5. Color System

RankingStudio implements a clean dark mode system derived from Viblo's dark/light modes.

*   **Primary Brand:** Classic Blue (`#3b82f6`) with hover states transitioning to `#2563eb`.
*   **Accent Brand:** Cyan (`#43acff`) for active selection highlights.
*   **Surface Colors:**
    *   `--surface-0` (Base background): `#0a0b0d` (dense near-black).
    *   `--surface-card` (Cards backdrop): `#111317` (rich dark card grey).
    *   `--surface-overlay` (Modals/Popups): `#181b21` (lighter elevated grey).
*   **Border Colors:** Standard border uses `#1f242c`. Active border transitions to `#3b82f6`.
*   **Text Colors:**
    *   Primary Text: `#f9fafb` (off-white for active labels).
    *   Secondary Text: `#9ca3af` (slate grey for auxiliary captions).
*   **Status Indicators:**
    *   `Success`: Green (`#10b981`)
    *   `Danger` / `Error`: Red (`#ef4444`)
    *   `Warning`: Amber (`#f59e0b`)

---

## 6. Component Inventory

### Navigation Bar
*   **Structure:** Horizontal full-width flex container (`h-16 flex justify-between items-center px-6 border-b bg-surface`).
*   **Interactive Tabs:** Tabs show an icon and a text label side-by-side with a horizontal gap of `8px` (`gap-2`). Hover adds a glow background; active adds a cyan bottom border.

### Editor Cards
*   **Structure:** Standard `.control-card` layout.
*   **Padding:** `16px 16px 14px` (`p-4` with slightly tighter bottom margin).
*   **State transitions:** Border glows on hover from gray to primary blue.

### Dropdowns / Select Boxes
*   **Structure:** Styled select elements.
*   **Padding:** `6px 12px`.
*   **Transitions:** Smooth active color border transition (`transition duration-200 ease-in-out`).

---

## 7. Forms

### Custom Input Wrappers
*   **Classes:** `.custom-input-wrapper`
*   **Layout:** `display: flex; align-items: center; border-radius: 10px; padding: 4px 10px; gap: 3px; min-height: 43px`.
*   **Interactive transitions:** Border transitions smoothly on hover/focus to `--primary-color`.

### Switch Controls
*   **Layout:** Flex row with gap `12px` (`gap-3`).
*   **Toggle Switch:** Round toggle head transitioning with `duration-200` from slate background to primary blue background.

---

## 8. Buttons

Viblo defines a clear hierarchy for call-to-actions:

```mermaid
graph LR
    A[Button Hierarchy] --> B[Primary: Solid Blue]
    A --> C[Secondary: Dark Grey Border]
    A --> D[Ghost / Reuse: Cyan Glassmorphism]
```

### Button Hierarchy Specifications
*   **Primary Button:** `bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 font-semibold transition`.
*   **Secondary Button:** `bg-transparent border border-gray-800 hover:border-gray-700 text-gray-300 rounded-lg px-4 py-2`.
*   **Ghost / Reuse Button:** Cyan semi-transparent background: `background: linear-gradient(131.24deg, rgba(67, 172, 255, 0.2), rgba(79, 86, 254, 0.2))` with text color `#43acff`. Used for auxiliary actions (e.g. "SHUFFLE CLIPS").
*   **States:** Disabled buttons are rendered with `opacity: 0.5; pointer-events: none`. Active clicks trigger micro-scaling (`scale-98`).

---

## 9. Navigation

*   **Header Navigation:** Top-level view switcher using the icon + label tab pattern.
*   **Tab System:** Main tab buttons have:
    *   SVG Icon (size `16px` / `w-4 h-4`)
    *   Tab Label (all-caps, font-size `11px`, bold, tracking-wide)
*   **Active Indicator:** Cyan highlight border (`border-brand-500`) with text colored in bright cyan/off-white.

---

## 10. Preview System

The phone frame preview is the central editing hub of the workspace:

*   **Phone Frame:** Strictly bounded 9:16 screen container size of `288px` x `512px`.
*   **Bezel Frame:** Device bezel simulated using `#1f2937` border frame with `28px` rounded corners and deep elevation box-shadows.
*   **Overlay Layering:**
    *   Z-index 10: Background video/blur backdrop.
    *   Z-index 20: Foreground cropped video.
    *   Z-index 40: Safe area lines and grids.
    *   Z-index 50: Interactive OverlayCanvas canvas.
    *   Z-index 60: Dash selection box and resize handles.
*   **Overlay Selection:** dashed bounding box (`border: 1.5px dashed rgba(99,230,237,0.9)`), 8 resize handle square boxes (`w-2 h-2 bg-white`), and top-center rotation handle.

---

## 11. Animation System

Animations should be micro-interactions that keep the interface responsive without delaying user workflows:

*   **Transition Timing Scale:**
    *   Fast: `100ms` (tab buttons highlight transitions).
    *   Standard: `200ms` (slider movements, drawer toggles).
    *   Slow: `300ms` (full page loading transitions).
*   **Timing Function:** `cubic-bezier(0.4, 0, 0.2, 1)` (standard ease-in-out curve).
*   **Loading spin:** Standard infinite conic spin animation on load stubs (`spin 1s linear infinite`).

---

## 12. Responsive Design

*   **Large Screens (>= 1024px):** 3-panel layout: Left (slots) -> Center (preview) -> Right (settings).
*   **Medium Screens (768px - 1023px):** Slots list stays left, preview stays center, right settings panel collapses into a bottom drawer or tab overlays.
*   **Mobile Screens (< 768px):** Single-column stacked viewport. slots, preview, and tabs stack vertically with touch swipe navigation.

---

## 13. Scrollbars

Unstyled default scrollbars disrupt visual cohesion. Scrollbars inside RankingStudio components must use the following standard theme overrides:

```css
/* Custom scrollbar override */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(156, 163, 175, 0.25);
  border-radius: 3px;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(156, 163, 175, 0.45);
}
```

---

## 14. Icons

*   **Icon Library:** Inline custom SVG icons modeled after FontAwesome 6 / Lucide.
*   **Standard Size:**
    *   Toolbar / tabs: `16px` (`w-4 h-4`).
    *   Buttons: `14px` (`w-3.5 h-3.5`).
*   **Alignment:** Always vertically aligned inside buttons (`inline-flex items-center justify-center`).

---

## 15. Shadows & Elevation

RankingStudio implements 3 distinct elevation levels for standard elements:

1.  **Low (Cards):** `box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2)` (subtle offset).
2.  **Medium (Dropdowns / Timeline controls):** `box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3)` (evident floating boundary).
3.  **High (Modals / Device frame backdrop):** `box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6)` (full shadow drop).

---

## 16. Mapping to RankingStudio

The table below maps the visual components of the Viblo mirror directly to the corresponding React components inside the `RankingStudio` codebase:

| Viblo Component | Current RankingStudio Component | Required Action | Change Specifications |
| :--- | :--- | :--- | :--- |
| **Main shell layout** | `EditorPage.tsx` | **Modify** | Maintain current 3-panel layout, align padding with standard `1.25rem`. |
| **Clip playback panel**| `PlaybackEditor.tsx` | **Modify** | Re-align list card paddings to `16px 16px 14px` to match Viblo `.control-card`. |
| **Timeline trimmer** | `TrimEditor.tsx` | **Modify** | Move hooks to the top unconditionally to satisfy React rules. Maintain active ticks and amber playhead. |
| **Overlay editing** | `OverlayCanvas.tsx` | **Modify** | Position drag wrappers exactly matching overlay bounding boxes rather than absolute full-screen overlays. |
| **Safe area visualization**| `SafeAreaOverlay.tsx` | **Keep** | Retain current Title Safe (8%) and Caption Safe (14%) overlays. |
| **Navbar header** | `App.tsx` | **Modify** | Keep "RANKINGSTUDIO V1.0" branding and cyan active tab selectors. |

---

## 17. UI Consistency Recommendations

*   **Unify Spacing scale:** Standardize all card paddings to exactly `p-4` (16px) or `p-3.5` (14px). Remove any custom pixel paddings (`p-[13px]`, etc.).
*   **Consolidate Borders:** Apply a single standard border color (`#1f242c`) across all cards, dropdowns, and settings tabs to prevent visual inconsistency.
*   **Unify Radius:** Restrict border radii to exactly `rounded-lg` (8px) for cards, and `rounded-md` (6px) for inputs, select boxes, and buttons.

---

## 18. Future UI Rules

All future UI development on RankingStudio must comply with the following mandatory visual design guidelines:

1.  **Strict Token Adherence:** Never introduce hardcoded color hex strings or arbitrary spacing pixel values inside inline HTML styling. Always use design tokens or Tailwind CSS equivalents.
2.  **Normalized Position Rule:** Every draggable overlay must strictly persist and load its coordinates in the normalized `1080` x `1920` space.
3.  **Hover Feedback Rule:** Every interactive button and form control must provide visible hover cues (e.g., color transitions or border highlight shifts).
4.  **Transitions Contract:** All color and border animations must use standard timing values (`duration-200 ease-in-out`).
5.  **Clean Code / Keep Logic:** The visual changes should be restricted only to styling; the underlying Zustand state hooks, backend API endpoints, and export pipelines must remain completely untouched.

---

## 19. Visual Reference & Architectural Precedence Contract

### Architectural Precedence
*   **Viblo as Design Reference Only:** The Viblo mirror is to be studied strictly as a layout and UX reference. Do not directly copy React Components, Business Logic, API Architecture, State Management, Routing, Backend Logic, or Project Structure. Recreate their visual counterparts (layout hierarchy, color hierarchy, margins, component proportions, hover behaviors, animation timings) within RankingStudio's existing architecture.
*   **RankingStudio Architecture Wins:** Whenever a Viblo visual pattern conflicts with RankingStudio's existing editor, state, or rendering architecture, **RankingStudio's architecture takes absolute precedence**.
*   **Frozen Systems (Do Not Modify):** The following backend and core rendering subsystems are frozen and must not be altered:
    *   `RenderService`
    *   `FFmpegBuilder`
    *   `VideoGraphBuilder`
    *   `OverlayPipeline`
    *   `ExportPipeline`
    *   `Queue System`
    *   `Diagnostics`
    *   `Import / Export`
    *   `Render Synchronization Engine` (`renderSync.ts` ↔ `render_layout_service.py`)

---

## 20. UI Implementation Priority

When implementing or polishing any screen, the implementation workflow must strictly follow this priority order:
1.  **Layout** (Grid columns, main panels, frame alignment)
2.  **Spacing** (Paddings, vertical margins, gaps)
3.  **Typography** (Font sizing, weights, line-heights)
4.  **Color System** (Surfaces, borders, active accents)
5.  **Component Hierarchy** (Layout variants, properties alignment)
6.  **Motion / Animation** (Hover timings, slide transitions)
7.  **Effects & Shadows** (Low/medium/high elevation drops)

*Note: Never style leaf components before the base shell layout has been finalized.*

---

## 21. Component Standardization

*   **Single Source of Truth:** Reusable UI elements (Buttons, Inputs, Cards, Panels, Modals, Dropdowns, Timelines, Preview frames, Tabs, Badges, Tooltips) must be defined exactly once.
*   **Expose Variants:** Enable styling adaptations by exposing variants (e.g., `<Button variant="primary">`) instead of copy-pasting duplicated HTML/Tailwind classes.
*   **Zero CSS Duplication:** Do not duplicate CSS files or styles across independent features.

---

## 22. Preview = Render Contract

The Live Preview is the primary design hub of the studio and must stay synchronized with the export engine at all times:
*   **Aspect Ratio Preservation:** Always maintain a strict 9:16 portrait viewport ratio.
*   **No Video Stretching:** Videos must scale correctly inside their containers.
*   **Layout Modes Equivalence:** Cover, Blur, Manual, and Center crop modes must display pixel-identically to the FFmpeg filter graph transformations.
*   **Overlay & Text Parity:** Drag positions, text wrapping origins, lines-spacing, and font-metrics must render exactly as they would be generated by the Pillow overlay rendering script.
*   **Safe Areas Parity:** Title Safe and Action Safe boxes shown on screen must map directly to the safe bounds of the output video.

---

## 23. Overlay Property Standards

All overlays (Header, Subtitle, Badge, Ranking List, and any future overlay additions) must comply with a uniform data structure in the editor's store:
*   `Visible` (Toggle display state)
*   `Position` (Normalized `X, Y` coordinates)
*   `Scale` (Normalized size multiplier)
*   `Rotation` (Degrees value)
*   `Opacity` (Alpha opacity percentage)
*   `Z-index` (Layer order precedence)
*   `Animation` (In/Out transition key)
*   `Lock State` (Prevent drag interactions)
*   `Selection State` (Current editor focus indicator)

---

## 24. Editing Interaction Performance

*   **No PNG Generation on Drag:** Do not invoke backend PNG rendering APIs or update assets database endpoints dynamically during pointer dragging.
*   **Animation Frames:** Use `requestAnimationFrame` for all real-time resize, rotation, and move drag actions in `OverlayCanvas`.
*   **Lazy Store Persistence:** Commit coordinate updates to the Zustand store only after the drag click has been released (`onPointerUp`).
*   **Targeted Re-renders:** Structure React components so that moving one overlay only triggers updates for that specific overlay container wrapper.
*   **Browser Cache Preservation:** Use deterministic version queries (e.g. `?v=<timestamp>`) for overlays and assets to take advantage of local browser caching.

---

## 25. Accessibility & Responsive Scalability

*   **States Availability:** Interactive elements must define Hover, Focus, Disabled, and Active states.
*   **Glow Ring:** Focused items must display a high-contrast focus ring (`0 0 0 0.2rem #bfdbfe`).
*   **Minimum Hit Targets:** All touch and mouse click points must have a minimum physical boundary of `40px` x `40px` to guarantee accessibility.
*   **Future Scalability:** All new visual components (Templates, AI tools, Asset browsers, transition packs) must strictly inherit and reuse the design system's established tokens, spacing scale, typography headers, and layout grids.

---

## 26. Permanent UI Contract

All future visual modifications must satisfy this contract before release approval:
*   [x] Uses shared layout constants
*   [x] Uses shared design tokens
*   [x] Uses standardized spacing scale
*   [x] Uses standardized typography scale
*   [x] Uses shared color palette
*   [x] Uses shared border radius
*   [x] Uses shared shadow system
*   [x] Uses shared animation timing
*   [x] Uses the shared Preview Layout Engine
*   [x] Does not duplicate positioning logic
*   [x] Does not introduce arbitrary pixel values
*   [x] Preserves Preview = Render synchronization
*   [x] Preserves backend architecture
*   [x] Maintains component consistency
*   [x] Avoids duplicate CSS and duplicated UI logic

---

## 27. Release Quality Gate

Before any UI change is merged, all of the following conditions must pass:

### Visual Validation
*   [ ] Preview visually matches exported MP4.
*   [ ] Header positions match.
*   [ ] Subtitle positions match.
*   [ ] Badge positions match.
*   [ ] Ranking list positions match.
*   [ ] Manual crop matches FFmpeg.
*   [ ] Blur crop matches FFmpeg.
*   [ ] Center crop matches FFmpeg.
*   [ ] Safe areas match.
*   [ ] No broken overlay images appear.

### Editor Validation
*   [ ] Overlay dragging is smooth.
*   [ ] Snap guides function correctly.
*   [ ] Selection outline renders correctly.
*   [ ] Undo / Redo restores previous state.
*   [ ] Keyboard shortcuts work.
*   [ ] Timeline scrubbing updates preview in real time.
*   [ ] No unnecessary backend calls occur during dragging.

### Code Quality
*   [ ] Frontend builds with 0 TypeScript errors.
*   [ ] Backend compiles successfully.
*   [ ] Existing regression tests pass.
*   [ ] Preview/Render validation tests pass.
*   [ ] No duplicated CSS.
*   [ ] No duplicated positioning logic.
*   [ ] Shared layout engine remains the single source of truth.

### Architecture
*   [ ] RenderService unchanged.
*   [ ] FFmpegBuilder unchanged.
*   [ ] VideoGraphBuilder unchanged.
*   [ ] OverlayPipeline unchanged.
*   [ ] ExportPipeline unchanged.
*   [ ] Diagnostics unchanged.
*   [ ] Import / Export unchanged.

*A UI feature is considered complete only when every item above passes.*
