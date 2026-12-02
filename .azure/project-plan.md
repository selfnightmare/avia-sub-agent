# Project Plan

**Status**: Planning
**Created**: 2026-12-02
**Mode**: NEW

---

## 1. Project Overview

**Goal**: Build a Russian, responsive, accessible browser form that turns flight-search criteria into a clear prompt for the existing Airfare Finder Copilot agent. It must not perform a live search or imply that it can book flights.

**App Type**: Static

**API Login**: No

**Mode**: NEW

**Deployment Plan**: No deployment plan found

---

## 2. Frontend - Vanilla HTML, CSS and JavaScript

| Component | Technology |
|-----------|------------|
| **Language** | JavaScript |
| **Framework** | Vanilla HTML, CSS and JavaScript |
| **Package Manager** | npm |
| **Test Runner** | Node.js built-in test runner |
| **Mocking Library** | node:test mock |
| **Test Command** | node --test |

---

## 3. Services Required

| Azure Service | Role in App | Environment Variable | Default Value (Local) | Classification |
|---------------|-------------|----------------------|-----------------------|----------------|

---

## 4. Prerequisites

### Run

| Tool | Service(s) | Installed | Version |
|------|------------|-----------|---------|
| Node.js | frontend | ✅ | v22.18.0 |
| npm | frontend | ✅ | 11.5.2 |

### Debug

| Tool | Service(s) | Installed | Version |
|------|------------|-----------|---------|
| Chrome or Edge | frontend | ❓ | Browser not confirmed by the current shell scan |

---

## 5. Design System & UI

**Component Library**: Pico.css
**Style Direction**: Clean, calm, and travel-focused: one-column task surface on mobile, restrained split layout on desktop, clear hierarchy, native form controls, and moderate 8–10px corners.
**Typography**: Segoe UI, system-ui

### Color Palette

| Token | Hex | Usage |
|-------|-----|-------|
| `primary` | `#245D78` | Main CTA, selected controls, links, and focus states |
| `accent` | `#D98B3E` | Small highlights and the optional return-trip accent |
| `surface` | `#F5F8FA` | Page background |
| `text` | `#17313D` | Headings and form labels |
| `muted` | `#647B86` | Helper text, captions, and secondary metadata |
| `border` | `#CAD7DE` | Field, card, divider, and section borders |

### Pages

| Page | Route | Purpose | Layout |
|------|-------|---------|--------|
| Поиск авиабилетов | `/` | Собрать параметры поездки и получить текстовый запрос для Copilot-агента | header, nav, main, form, action-bar, footer |

### Sample Content

Поиск авиабилетов — пример запроса:
| Город отправления | Город назначения | Даты | Пассажиры | Багаж | Цель |
|-------------------|------------------|-------|-----------|-------|------|
| Берлин, BER | Лиссабон, LIS | 18–25 февраля 2027 | 1 взрослый | Ручная кладь 8 кг | Цена |
| Мадрид, MAD | Рим, FCO | 20–27 января 2027 | 1 взрослый | Регистрируемый 20 кг | Прямой рейс |
| Прага, PRG | Афины, ATH | 5–12 мая 2027 | 2 взрослых | Без багажа | Низкая цена |

Форма — отправление: Берлин · назначение: Лиссабон · тип: туда-обратно · класс: Эконом · пересадки: максимум одна · валюта: EUR

---

## 6. Project Structure

```
/
├── index.html
├── styles.css
├── app.js
├── assets/
│   └── icons/
└── tests/
    └── app.test.js
```

---

## 7. Route Definitions

| # | Method | Path | Description | Request Body | Response Body | Status Codes |
|---|--------|------|-------------|--------------|---------------|--------------|
| 1 | GET | `/` | Display the flight-criteria form | — | Static HTML page | 200 |
| 2 | CLIENT | `/request-preview` | Generate a Russian prompt locally; no server call is made | Flight criteria object | Generated prompt text | — |
| 3 | CLIENT | `/clipboard` | Copy the generated prompt to the clipboard | Prompt text | Browser Clipboard API result | — |

---

## 8. Next Steps

1. Run **azure-project-scaffold** to execute this plan
2. Run the static frontend locally and verify responsive and keyboard behavior
3. Run browser smoke tests for validation, prompt generation, clearing, and clipboard feedback
4. Deploy the static output to a static web host when ready
