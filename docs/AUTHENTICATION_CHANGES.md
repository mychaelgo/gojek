# Gojek API Authentication Changes (v5.x)

## Summary

As of Gojek app version 5.x, the authentication system has been migrated from `goid.gojekapi.com` to `accounts.goto-products.com`. The old endpoints return 404.

## Key Findings

### iOS vs Android

| Feature | iOS | Android |
|---------|-----|---------|
| Firebase App Check | **NOT required** | Required |
| Auth domain | `accounts.goto-products.com` | `accounts.goto-products.com` |
| Certificate pinning | No (mitmproxy works) | Yes (blocks mitmproxy) |
| Signature headers (X-E1/E2/E3/M1) | Required for API calls | Required for API calls |

### What Changed

1. **Authentication domain migrated**
   - Old: `goid.gojekapi.com/goid/login/request` → Returns 404
   - New: `accounts.goto-products.com/goto-auth/*`

2. **New login flow** (via `accounts.goto-products.com`)
   - `POST /goto-auth/login/methods` — Check phone number, get verification methods
   - `POST /cvs/v1/initiate` — Request OTP (SMS or WhatsApp)
   - `POST /cvs/v1/verify` — Submit OTP code
   - `POST /goto-auth/token` — Exchange auth code for access/refresh tokens

3. **SSO Login** (device-based, no OTP needed if device is registered)
   - `POST /goto-auth/sso/login` — Returns account list + auth_code
   - `POST /goto-auth/token` — Exchange auth_code for tokens

4. **GoPay PIN verification** (via `customer.gopayapi.com`)
   - `GET /api/v2/challenges/{id}/pin-page/nb` — Get PIN challenge
   - `POST /api/v1/users/pin/tokens/nb` — Submit PIN

5. **Signature headers required for API calls**
   - `X-E1` — Per-request signature tied to URL path (cannot be reused across endpoints)
   - `X-E2` — Static device fingerprint
   - `X-E3` — MD5 hash of request body (GET requests: `d41d8cd98f00b204e9800998ecf8427e`)
   - `X-M1` — Key-value pairs with timestamp

### Authentication Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    Login Flow (New User)                      │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  1. POST /goto-auth/login/methods                            │
│     Body: { phone_number, client_id, client_secret }         │
│     Response: { methods: ["otp_sms", "otp_wa"],              │
│                verification_id }                              │
│                                                               │
│  2. POST /cvs/v1/initiate                                    │
│     Body: { verification_id, verification_method,             │
│             phone_number, client_id, client_secret }          │
│     Response: { otp_token, otp_length }                      │
│                                                               │
│  3. POST /cvs/v1/verify                                      │
│     Body: { verification_id, otp_token, otp,                 │
│             client_id, client_secret }                        │
│     Response: { auth_code, account_id }                      │
│                                                               │
│  4. POST /goto-auth/token                                    │
│     Body: { account_id, token: auth_code,                    │
│             grant_type: "auth_code",                          │
│             client_id, client_secret }                        │
│     Response: { access_token, refresh_token }                │
│                                                               │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                SSO Flow (Registered Device)                   │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  1. POST /goto-auth/sso/login                                │
│     Body: { host_device_id, client_device_id,                │
│             authorizer_id: "gopay:consumer:app",              │
│             client_secret, sha_key }                          │
│     Response: { account_list, auth_code }                    │
│                                                               │
│  2. POST /goto-auth/token                                    │
│     Body: { account_id, token: auth_code,                    │
│             grant_type: "auth_code",                          │
│             client_id, client_secret }                        │
│     Response: { access_token, refresh_token }                │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

### Required Headers

#### For Authentication Endpoints (`accounts.goto-products.com`)
```
X-AppId: com.go-jek.ios
X-AppVersion: 5.57.1
X-DeviceOS: iOS, 26.3.1
X-PhoneMake: Apple
X-PhoneModel: iPhone
X-Platform: iOS
X-PushTokenType: APN
X-UniqueId: <device-uuid>
X-Session-ID: <session-uuid>
X-User-Type: customer
Content-Type: application/json
```

#### For API Endpoints (`api.gojekapi.com`, `customer.gopayapi.com`)
All of the above, plus:
```
Authorization: Bearer <access_token>
X-E1: <per-request-signature>
X-E2: <device-fingerprint>
X-E3: <md5-of-request-body>
X-M1: <key-value-pairs-with-timestamp>
```

### Token Format

Tokens are JWE (JSON Web Encryption):
- 5 parts separated by dots
- Header: `{"alg":"dir","cty":"JWT","enc":"A128GCM","typ":"JWT","zip":"DEF"}`
- ~1300 characters

### Credentials

- `client_id`: `gojek:consumer:app`
- `client_secret`: `pGwQ7oi8bKqqwvid09UrjqpkMEHklb`
- `authorizer_id`: `gopay:consumer:app` (for SSO login)

### Deprecated Endpoints

| Old Endpoint | Status | Replacement |
|-------------|--------|-------------|
| `goid.gojekapi.com/goid/login/request` | 404 | `accounts.goto-products.com/goto-auth/login/methods` + `/cvs/v1/initiate` |
| `goid.gojekapi.com/goid/token` | 404 | `accounts.goto-products.com/goto-auth/token` |

## SDK Changes

The new `auth-gojek-node` SDK replaces `goid-gojek-node` for authentication:

```javascript
const { AuthApi, createIOSDeviceConfig } = require('@clawdiab/gojek-auth');

const auth = new AuthApi(createIOSDeviceConfig());

// Check login methods
const methods = await auth.loginMethods('81234567890');

// Request OTP
const otp = await auth.requestOTP('81234567890', methods.data.verification_id);

// Verify OTP
const verify = await auth.verifyOTP('1234', otp.data.otp_token, methods.data.verification_id);

// Get access token
const token = await auth.exchangeToken(verify.data.auth_code, verify.data.account_id);
console.log(token.data.access_token);
```

## References

- [Firebase App Check Documentation](https://firebase.google.com/docs/app-check)
- [Play Integrity API](https://developer.android.com/google/play/integrity)
