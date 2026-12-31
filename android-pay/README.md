# SH7NA Pay Android

Android companion project is in `android-pay/`.

- Application ID: `com.sh7na.pay`
- Minimum Android: API 23
- Target Android: API 35
- Uses `RECEIVE_SMS` only; no SMS inbox access or outbound SMS permission.
- Builds a debug APK through the GitHub Actions workflow.
- Stores only extracted payment fields locally and sends them to the SH7NA Pay device-sync endpoint over HTTPS.
- All received SMS-derived records are unverified and require manual review in the SH7NA admin panel.

See [the setup guide](../docs/SH7NA_PAY_ANDROID.md) for pairing, installation, and limitations.
