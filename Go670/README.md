# Battery Survival — Go670

Single-screen 2D survival game built with HTML5 Canvas (960×540 logical resolution) and vanilla JavaScript.

## Level 1 Playthrough & Verification

| Step | Input / Action | Observed Result |
| --- | --- | --- |
| Fresh Load | Open `Go670/index.html` | Canvas renders `960×540`, `L1: 0/2`, `Time: 0.0s`, `Score: 0`, `Units: 10 (Next: 8)`, `"Press Start to Begin"` overlay. |
| Start & First Hint | Click `Start` | Game starts, tutorial active, `"Hint: Move pointer to collect the green battery cell"` appears, hazards remain dimmed/inactive. |
| Incorrect Action (Near Miss) | Click `(149, 440)` (1px outside `NAV` node radius `28`) | Rejected; `NAV` remains `idle`, `Units` stays `10`. |
| Legal Power Allocation | Click `NAV` at `(120, 440)` or press `[1]` twice | `NAV` transitions `idle` → `selected` → `complete`, `Units` debits `2` per step (`10 → 8 → 6`), Nav/Def updates to `75% / 25%`. |
| Restart (`R` / `Retry`) | Press `[R]` or click `Retry` | Clean reset: `L1: 0/2`, `Time: 0.0s`, `Score: 0`, `Units: 10`, `Nav 50% / Def 50%`, tutorial hint restored. |
| Complete Winning Sequence | Collect both green energy cells (`2/2`) | Hint removed after 1st cell, hazards activate, 2nd cell triggers `"Level 1 Complete! Battery Survival Mastered"`, HUD readout freezes. |

## Controls
- **Pointer:** Move to steer craft; click `NAV` / `DEF` nodes to allocate power.
- **Keyboard:** `[1]` `NAV`, `[2]` `DEF` (2 units per action), `[R]` clean reset.
