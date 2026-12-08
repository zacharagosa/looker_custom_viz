# Dorling Proportional-Circle Geographic Cartogram (`dorling_proportional_cartogram`)

A non-overlapping force-packed geographic cartogram built with **D3.js v7 Force Simulation** and **TopoJSON**, designed to eliminate land-area bias on choropleth maps by encoding region magnitude in true area-proportional circles (or Demers squares) anchored near their geographic centroids.

![Dorling Proportional-Circle Geographic Cartogram Preview](screenshot.png)

## Visual Paradigm & Key Features

- **Eliminates Geographic Area Distortion**: Large, low-population states or countries shrink to their true metric weight while dense, compact jurisdictions (e.g., NJ, MA, CT, RI, MD, DC) expand cleanly without overlapping.
- **Four Cartographic Display Modes**:
  - **Dorling Packed Circles** (`dorling_circles`): Deterministic collision-free D3 force-packed proportional circles over subtle ghost geographic outlines.
  - **Dorling + Centroid Tethers** (`dorling_tethered`): Emphasizes centroid anchor dots and displacement tether lines showing how far each circle shifted from its geographic origin.
  - **Demers Packed Squares** (`demers_squares`): Equal-area proportional squares packed via an AABB collision solver.
  - **Unpacked Geo Centroids** (`centroid_bubbles`): Places proportional circles directly at true geographic centroids for before/after comparison.
- **Dual Geographic Scope (`auto` Detection)**: Automatically detects US States (full names, 2-letter postal abbreviations, or FIPS codes on `Albers USA`) or World Countries (English names, common aliases, ISO Alpha-2/3, or numeric ISO on `Natural Earth`).
- **Bivariate Encoding & Contrast-Aware Labels**: Map one measure to true circle area ($r \propto \sqrt{v}$) and an optional second measure (or category dimension) to fill color, with luminance-aware inside labels and native Looker drill-down menus.
- **Clean 2-Tab Configuration (`Display` & `Style`)**: Query-driven field-role dropdowns populated automatically via `registerOptions`, debounced `ResizeObserver`, and a chart-first canvas occupying >90% of the viewport by default.

## Required Fields

| Role | Requirement | Examples |
| :--- | :--- | :--- |
| **Geography Dimension** | 1 State or Country dimension | `users.state`, `users.country` |
| **Area Measure (Size)** | 1 Numeric measure ($v \ge 0$) | `order_items.total_sale_price` |
| **Color Measure** *(Optional)* | 1 Numeric measure for fill color | `order_items.average_sale_price`, `order_items.return_rate` |
| **Category Group** *(Optional)* | 1 Categorical dimension for group coloring | `users.region` |

## LookML Manifest Snippet

```lkml
visualization: {
  id: "dorling_proportional_cartogram"
  label: "Dorling Proportional-Circle Geographic Cartogram"
  url: "https://storage.googleapis.com/looker-custom-viz-public-assets/dorling_proportional_cartogram.js"
  dependencies: [
    "https://d3js.org/d3.v7.min.js",
    "https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js"
  ]
}
```
