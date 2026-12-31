# SH7NA Pay Android companion

This is a privately installed companion app for the dedicated Vodafone Cash wallet phone.

## What it does

- Pairs with the one-time device token created in the SH7NA admin panel.
- Optionally receives incoming SMS broadcasts after the phone owner grants Android's `RECEIVE_SMS` permission and explicitly turns on automatic capture.
- Parses a narrow set of messages locally: the text must identify Vodafone Cash and describe an incoming/received/credited payment.
- Stores only the extracted amount, transaction reference (when present), sender phone (when present), timestamp, and a local event hash.
- Queues extracted events locally and synchronizes them when an internet connection is available.
- Keeps every uploaded event unverified. It never marks an order paid or triggers UC fulfillment.

## Data the app does not collect

- It does not request `READ_SMS`, `SEND_SMS`, or notification-listener access.
- It does not read the SMS inbox or retain the source message body.
- It does not upload OTPs, verification codes, unrelated messages, contact lists, or advertising data.
- It does not send SMS messages.

The one-time device token is encrypted with an AES-GCM key stored by Android Keystore. Transfer queue rows contain only parsed fields. Network requests use HTTPS and send only those fields to `https://sh7na.vercel.app/api/payment-device/sync`.

## Build

The GitHub Actions workflow `.github/workflows/build-sh7na-pay-android.yml` runs parser unit tests and builds:

`android-pay/app/build/outputs/apk/debug/app-debug.apk`

The generated APK is uploaded as the `SH7NA-Pay-Android-debug` workflow artifact for 14 days. This is a debug/sideload build, not a Play Store release build.

## Pair and activate

1. Open **SH7NA Pay** in the SH7NA admin panel.
2. Create a one-time phone-link token. Copy it immediately; it is only shown once.
3. Open the app on the dedicated wallet phone, paste the token, and tap **ربط الجهاز**.
4. Review the disclosure in the app. Grant `RECEIVE_SMS` only if you agree to the described use.
5. Turn on **تفعيل الالتقاط التلقائي**.
6. Send a small real test transfer to the wallet and check the app queue and SH7NA Pay admin event inbox.

If the phone has no internet, parsed fields remain in the local queue. WorkManager retries when connectivity returns; **مزامنة الآن** can also be used manually.

## Important limitations

- SMS sender IDs and wording vary between Vodafone Cash messages. The parser is intentionally narrow and should be checked against a real, redacted receipt from the wallet phone before depending on automatic capture.
- A matching SMS is not cryptographic proof that funds reached the wallet. Sender spoofing, forwarding, delayed messages, and altered notifications are possible. The admin dashboard must continue to verify the actual wallet balance/transaction independently before confirming a payment.
- SMS permissions are tightly restricted for Google Play distribution. This companion is intended for direct installation on the owner's dedicated phone, not Play Store publication in its current role.
- The current implementation supports manual entry as a fallback and does not alter package prices, customer payment settings, Sha7nawy, or the store's fulfillment workflow.
