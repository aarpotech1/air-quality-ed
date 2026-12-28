# Test Air Quality Ed — AQI companion

Testers are welcome to try Air Quality Ed and report bugs, confusing results, accessibility issues, or ideas for making air-quality checks clearer.

## Quick checks

- Enter PM2.5 `0` and PM10 `0`; expect a Good estimate.
- Enter PM2.5 `9.1` and PM10 `0`; the PM2.5 sub-index should move above Good.
- Enter a PM10 reading that produces the higher sub-index; the overall AQI should follow the higher pollutant value.
- Run two checks with the same room or station label and compare the displayed trend. Use the same sensor and averaging period for a meaningful comparison.
- Try a blank field, a negative number, or a value above the input limit; Ed should not accept invalid readings.
- Try the “Ask Ed AI to explain” action if a Gemini key has been connected; compare the explanation to the fixed AQI result displayed by the calculator.

These checks use sample values only. Ed does not connect to a sensor or fetch live local data. Its calculation is an estimate from user-entered 24-hour means, not an official local report or medical advice.

## Send feedback

Open a GitHub issue using the **Ed tester report** template. Include your device and browser, the values and station label you entered, the steps you took, what you expected, and what Ed showed. Do not include personal health information or API keys.

## Proprietorship and credit

Ed build proprietor: **AARPOTECH1**. The upstream Minty Moe credit is retained as required: **Minty Moe, by Richard Dale Medcoff Jr., AARPOTECH**. See the [AARPOTECH Attribution License](LICENSE) and [Ed provenance](ED-PROVENANCE.md).
