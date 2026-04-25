# Gojek API Authentication Changes (v5.x)

## Summary

As of Gojek app version 5.x, the Gojek API has implemented Firebase App Check as a mandatory security layer. This breaks the unofficial API library as it requires device attestation tokens that can only be generated from a real Android device with Google Play Services.

## Technical Details

### What Changed

1. **Firebase App Check Integration**
   - New header required: `x-firebase-appcheck`
   - Token must be obtained via Firebase App Check SDK
   - Requires either Play Integrity API or reCAPTCHA Enterprise

2. **Play Integrity API**
   - Device attestation required for API calls
   - Can only be generated on real Android devices
   - Verifies device integrity and app authenticity

3. **Version Requirements**
   - App versions < 4.90: Rejected with "update required" error
   - App versions >= 4.90: Require Firebase App Check token
   - Current latest: 5.57.2

### API Response Codes

| Version | Response Code | Message |
|---------|--------------|---------|
| < 4.90 | `goid:error:ratelimited:device` | "Update required" |
| >= 4.90 | `GoPay-1000` | "Internal server error" (missing App Check) |

### Required Headers (v5.x)

```
x-appversion: 5.57.2
x-appid: com.gojek.app
x-deviceos: Android,14
x-user-type: customer
x-phonemake: Samsung
x-phonemodel: SM-G998B
x-pushtokentype: FCM
x-platform: Android
x-uniqueid: <device-unique-id>
X-DeviceToken: <fcm-push-token>
X-Device-ID: <device-id>
x-firebase-appcheck: <firebase-app-check-token>  <-- NEW, REQUIRED
```

### Firebase App Check Token Generation

The token must be obtained through one of these methods:

1. **Play Integrity API** (recommended for Android)
   ```
   POST https://firebaseappcheck.googleapis.com/v1/projects/{project}/apps/{app}:exchangePlayIntegrityToken
   ```

2. **reCAPTCHA Enterprise** (for web)
   ```
   POST https://firebaseappcheck.googleapis.com/v1/projects/{project}/apps/{app}:exchangeRecaptchaEnterpriseToken
   ```

Both require:
- Firebase project ID (Gojek's internal project)
- Firebase app ID
- API key (embedded in APK)

## Impact on This Library

The library **cannot function** without:
1. A real Android device with Google Play Services
2. Or a valid Firebase App Check token from another source
3. Or Gojek providing an official API

## Possible Solutions

1. **Use a real Android device** - Run the library on-device where Firebase App Check can generate valid tokens
2. **Reverse engineer the token generation** - Extremely difficult, requires extracting Firebase config and potentially violating ToS
3. **Wait for official API** - Gojek may provide official API access in the future
4. **Use older app version** - Not viable as old versions are blocked

## Credentials Still Valid

The following credentials extracted from APK v5.57.2 remain unchanged:
- `client_id`: `gojek:consumer:app`
- `client_secret`: `pGwQ7oi8bKqqwvid09UrjqpkMEHklb`

These are correct but insufficient without the App Check token.

## References

- [Firebase App Check Documentation](https://firebase.google.com/docs/app-check)
- [Play Integrity API](https://developer.android.com/google/play/integrity)
