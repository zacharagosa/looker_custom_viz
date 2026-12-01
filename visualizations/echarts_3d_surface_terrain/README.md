# Interactive 3D Surface & Volatility Terrain (ECharts GL) (`echarts_3d_surface_terrain`)

An interactive WebGL 3D continuous topographic surface, volumetric bar matrix, and isometric point cloud visualization for Google Cloud Looker, built with **Apache ECharts 5** and **ECharts-GL**.

## Visual Paradigm & Key Capabilities

- **Chart-First 3D WebGL Terrain**: Dedicates 92%+ of the viewport directly to the rotatable 3D perspective stage (`hudMode` hidden by default, light-mode publication theme).
- **4 Rendering Modes (`displayMode`)**:
  1. `surface_wireframe`: Continuous 3D topographic surface with crisp wireframe mesh (default).
  2. `smooth_terrain`: Pure shaded continuous terrain without grid wireframe.
  3. `bar3d_pillars`: Volumetric 3D beveled pillar matrix (`bar3D`).
  4. `scatter3d_iso`: 3D isometric point cloud (`scatter3D`) with size + color encoding.
- **Flexible Data Shapes**:
  - **2D Continuous / Categorical Grids**: 2 Dimensions (`X`, `Y`) + 1+ Numeric Measures (`Z`, plus optional 4th `Color` measure).
  - **Pivoted Queries**: 1 Row Dimension + 1 Pivot Dimension + 1 Numeric Measure.
  - **Multi-Measure Matrices**: 1 Row Dimension + 2+ Numeric Measures.
- **Strict 2-Tab Options (`Display` & `Style`)**: Query-driven dynamic field-role dropdowns via `registerOptions`, camera angle presets (`isometric`, `low_angle`, `top_down`, `side_profile`), optional auto-rotate, 5 scientific elevation color ramps + custom 3-stop hex gradient, and native `LookerCharts.Utils.openDrillMenu` drill-downs.

## Demo Dataset

Bound to `void_weaver_analytics::cloud_latency_surface` (`aragosalooker.vw_consumption.cloud_latency_surface`), a 21 &times; 21 (441-point) cloud telemetry surface mapping **Ingress Load (kQPS)** &times; **Worker Concurrency (Threads)** against **P99 Tail Latency (ms)**, **Sustained Throughput (kRPS)**, **Error Rate (%)**, and **Cost per 1M Requests ($)**.
