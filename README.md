# Air Quality Ed — AQI Companion

**Air Quality Ed 1.0.0 is a focused air-quality companion built on the AARPOTECH KUJO AI codebase.** It combines a transparent U.S. EPA AQI estimate for user-entered 24-hour PM2.5 and PM10 averages with Ed's conversational explanations.

Repository: https://github.com/aarpotech1/air-quality-ed

## Use Ed

Enter readings from an air-quality sensor, label the room or station, and run an air-quality check. Ed shows the individual pollutant AQI estimates, the highest overall category, a short exposure-reduction note, and the rolling trend against up to three previous checks on this device for the same label. Use “Ask Ed to explain” to send the result to the AI chat.

Ed does not connect to a sensor or fetch live monitor data. The estimate is only as reliable as the values and averaging period entered; it is not an official local AQI report or medical advice. Follow local health guidance.

## AI connection

The original KUJO backend and library remain the engine. Add a Gemini API key in FreeMilk to enable fresh AI reasoning and tailored explanations; without a key, Ed still calculates AQI locally and can answer from the built-in library.

The Python `databot ai py` file described in the request was not included in this repository, so its `TelemetryWindow`, `SkillRegistry`, `air_quality_check`, `shock_check`, `HTTPJsonBackend`, `WeightedPolicyBackend`, and `CustomAIAdvisor` classes are not imported by this build. Air Quality Ed implements the selected `air_quality_check` experience in the existing KUJO server and browser UI. The rolling history is local to the browser; no telemetry or live sensor data is fetched.

## Run

The app is a Node.js server listening on `0.0.0.0:$PORT` (default 8080). The included Dockerfile installs its runtime requirements. In FreeMilk, tap Run to publish the private preview.

## Lineage and credit

This derivative retains the AARPOTECH Attribution License and the required visible credit:

> **Minty Moe, by Richard Dale Medcoff Jr., AARPOTECH**

The underlying KUJO source is available at https://github.com/aarpotech1/kujo-testers. The older KUJO repository at https://github.com/aarpotech1/kujo is private. Historical knowledge files and protocol names are retained as source material and for compatibility.


## Test Air Quality Ed

Testers are welcome. Try the AQI checks with known values, compare repeat readings from one labeled station, and report confusing results or bugs through the repository's tester-report issue form. See [TESTERS-WANTED.md](TESTERS-WANTED.md) for a short checklist.

## Proprietorship and upstream license

The Ed application and Ed-specific air-quality feature in this build are designated as the property of **AARPOTECH1**, the sole proprietor of this Ed build. The underlying KUJO and Minty Moe source remains subject to its included license; Ed does not claim authorship of that upstream work. The required upstream credit remains visible and unaltered: **Minty Moe, by Richard Dale Medcoff Jr., AARPOTECH**.
