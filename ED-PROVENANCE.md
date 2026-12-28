# Air Quality Ed provenance and proprietorship

Air Quality Ed is an air-quality companion built on the KUJO server and assistant codebase. The Ed-specific interface, AQI check, local trend presentation, and this Ed build are designated as the property of **AARPOTECH1**, the sole proprietor of this build.

This statement applies to the Ed-specific build; it does not transfer or claim authorship of the underlying KUJO, Minty Moe, or other upstream works. Their original license and credits remain in this repository. In particular, the AARPOTECH Attribution License requires the following credit to stay visible and unaltered:

> Minty Moe, by Richard Dale Medcoff Jr., AARPOTECH

Ed's AQI estimate uses user-entered 24-hour mean PM2.5 and PM10 concentrations and U.S. EPA AQI breakpoints. The rolling trend uses up to three previous checks stored in the browser on the user's device. Ed has no live sensor connection in this build and does not provide medical advice.

## Runtime records

The deployable source is published at https://github.com/aarpotech1/air-quality-ed. The `door3` maintenance records retain their payload bytes, and the legacy ZIP microfilm is named `door3/microfilm.legacy-zip-data` so the ZIP web publisher does not reject it. New microfilms use `door3/microfilm.tar`; the old ZIP is not read by the app.
