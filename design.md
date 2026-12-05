# HookRelay design system

A calm, dense developer tool. Dark theme first, light theme supported.

## Colors
| Token | Dark | Light | Use |
|---|---|---|---|
| background | #0B0D10 | #FFFFFF | Page |
| surface | #14171C | #F6F7F9 | Cards, panels |
| surface-hover | #1C2027 | #ECEEF2 | Hover, selected |
| border | #272C35 | #DDE1E7 | Dividers, inputs |
| foreground | #E8EAED | #14171C | Main text |
| muted | #9AA3AF | #5B6472 | Secondary text |
| primary | #8B7CF6 | #5B45D6 | Actions, focus |
| primary-foreground | #0B0D10 | #FFFFFF | Text on primary |
| success | #3FB950 | #1A7F37 | 2xx, delivered |
| warning | #D29922 | #8A5D00 | Retrying, 4xx |
| danger | #F85149 | #C62F28 | Failed, 5xx |

Never show status by color alone; add a label or icon.

## Typography
- UI: Geist Sans. Code, URLs, headers, payloads: Geist Mono. Load with next/font.
- Sizes: 12, 14 (default), 16, 20, 24, 32 px
- Weights: 400, 500, 600
- Line height: 1.5 body, 1.25 headings

## Shape and spacing
- Radius: 4px badges, 6px buttons and inputs, 10px cards and dialogs, full for status dots
- Spacing: 4, 8, 12, 16, 24, 32, 48 px
- Borders: 1px. Shadows only on dialogs and menus.

## Components
- Buttons: primary, secondary, ghost, danger; heights 32 and 40px
- Inputs: 40px, visible 2px primary focus ring
- Status badge: icon, label, tinted background
- Request list row: method, path, status, time
- Every data view has loading, empty and error states

## Layout
- Desktop: endpoint sidebar 240px, request list 360px, detail takes the rest
- Below 768px: one column with back navigation

## Icons and motion
- Lucide icons, 16 or 20px
- Transitions 150ms; respect reduced motion

## Rule
Define colors, radius and fonts as CSS variables mapped into Tailwind. No hard-coded values in components.