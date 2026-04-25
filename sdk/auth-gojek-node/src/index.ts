/**
 * Gojek Authentication SDK
 * Handles authentication via accounts.goto-products.com
 * 
 * Based on captured iOS traffic from Gojek app v5.57.1
 * 
 * LOGIN FLOWS:
 * 
 * 1. PIN Flow (for existing users with PIN set):
 *    POST /goto-auth/login/methods → verification_id
 *    POST /cvs/v1/initiate (goto_pin) → challenge_id
 *    POST /cvs/v1/verify (validation_jwt) → verification_token
 *    POST /goto-auth/accountlist → 1fa_token
 *    POST /goto-auth/token (grant_type: cvs) → access_token
 * 
 * 2. OTP Flow (for users without PIN or choosing OTP):
 *    POST /goto-auth/login/methods → verification_id
 *    POST /cvs/v1/initiate (otp_sms/otp_wa) → otp_token
 *    POST /cvs/v1/verify (otp code) → verification_token
 *    POST /goto-auth/accountlist → 1fa_token
 *    POST /goto-auth/token (grant_type: cvs) → access_token
 * 
 * 3. SSO Flow (for trusted/already-logged-in devices):
 *    POST /goto-auth/sso/login → auth_code
 *    POST /goto-auth/token (grant_type: auth_code) → access_token
 * 
 * LIMITATIONS:
 * - X-E1 header: Per-request signature, cannot be generated without reverse-engineering iOS app
 * - validation_jwt: RS256-signed JWT containing encrypted PIN, generated client-side
 * - Without X-E1, API returns GoPay-1000 error
 */

import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';

// Base URL for authentication
export const BASE_PATH = 'https://accounts.goto-products.com';

// Default credentials
export const DEFAULT_CLIENT_ID = 'gojek:consumer:app';
export const DEFAULT_CLIENT_SECRET = 'pGwQ7oi8bKqqwvid09UrjqpkMEHklb';
export const DEFAULT_AUTHORIZER_ID = 'gopay:consumer:app';

// Static device fingerprint (X-E2) - captured from iOS device
export const DEFAULT_X_E2 = 'C3948F5848C29AB28455A1BFA32A8';

/**
 * Device configuration for API requests
 */
export interface DeviceConfig {
  appId: string;
  appVersion: string;
  deviceOs: string;
  phoneMake: string;
  phoneModel: string;
  platform: string;
  pushTokenType: string;
  uniqueId: string;
  sessionId: string;
  deviceToken?: string;
  xE2?: string;  // Device fingerprint
}

/**
 * Create default device config for iOS
 */
export function createIOSDeviceConfig(): DeviceConfig {
  const generateUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    }).toUpperCase();
  };

  return {
    appId: 'com.go-jek.ios',
    appVersion: '5.57.1',
    deviceOs: 'iOS, 26.3.1',
    phoneMake: 'Apple',
    phoneModel: 'Apple, iPhone 17 Pro Max',
    platform: 'iOS',
    pushTokenType: 'APN',
    uniqueId: generateUUID(),
    sessionId: generateUUID(),
    xE2: DEFAULT_X_E2,
  };
}

/**
 * Create default device config for Android
 */
export function createAndroidDeviceConfig(): DeviceConfig {
  const generateHexId = () => {
    return Array.from({ length: 16 }, () => 
      Math.floor(Math.random() * 16).toString(16)
    ).join('').toUpperCase();
  };

  return {
    appId: 'com.gojek.app',
    appVersion: '5.57.2',
    deviceOs: 'Android, 14',
    phoneMake: 'Samsung',
    phoneModel: 'SM-G998B',
    platform: 'Android',
    pushTokenType: 'FCM',
    uniqueId: generateHexId(),
    sessionId: generateHexId(),
  };
}

// ==================== Request/Response Types ====================

export interface LoginMethodsResponse {
  data?: {
    default_method: string;
    methods: string[];
    verification_id: string;
    social_media_linking?: {
      is_google_linked: boolean;
      is_apple_linked: boolean;
    };
    phone_number: string;
    country_code: string;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string; message_title?: string }>;
}

export interface CVSInitiateResponse {
  data?: {
    // For OTP flow
    otp_token?: string;
    otp_length?: number;
    retry_timer_in_seconds?: number[];
    metadata?: { phone: string };
    // For PIN flow
    challenge_id?: string;
    fr_token_details?: {
      challenge_token: string;
      user_token: string;
    };
    device_mapped_for_dbl?: boolean;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

export interface CVSVerifyResponse {
  data?: {
    verification_token: string;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

export interface AccountListResponse {
  data?: {
    account_list: Array<{
      account_id: string;
      fullname: string;
      email: string;
      phone_number: string;
      image: string;
    }>;
    '1fa_token': string;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

export interface TokenExchangeResponse {
  data?: {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

export interface SSOLoginResponse {
  data?: {
    account_list: Array<{
      account_id: string;
      fullname: string;
      email: string;
      phone_number: string;
      country_code: string;
      image: string;
      last_active: string;
    }>;
    registered: boolean;
    auth_code: string;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

// ==================== Auth API Class ====================

/**
 * Gojek Authentication API
 * 
 * IMPORTANT: Most endpoints require X-E1 signature header which is generated
 * by the iOS/Android app using a proprietary algorithm. Without valid X-E1,
 * the API returns "GoPay-1000" error.
 * 
 * Workaround: Capture X-E1 from a real device using mitmproxy and pass it
 * via the signatureHeaders parameter. Note that X-E1 is request-specific
 * and expires quickly.
 */
export class AuthApi {
  private axios: AxiosInstance;
  private deviceConfig: DeviceConfig;
  private clientId: string;
  private clientSecret: string;
  private sessionTimestamp: number;

  constructor(
    deviceConfig?: DeviceConfig,
    clientId: string = DEFAULT_CLIENT_ID,
    clientSecret: string = DEFAULT_CLIENT_SECRET,
    basePath: string = BASE_PATH
  ) {
    this.deviceConfig = deviceConfig || createIOSDeviceConfig();
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.sessionTimestamp = Date.now();
    
    this.axios = axios.create({
      baseURL: basePath,
      timeout: 30000,
    });
  }

  /**
   * Generate X-M1 header value
   * Format: 3:<sessionTs>-<uniqueId>,12:VKEY_DISABLED,13:1001,14:<currentTs>
   * Note: Order of components can vary
   */
  private generateXM1(): string {
    const now = Math.floor(Date.now() / 1000);
    const uniqueIdShort = this.deviceConfig.uniqueId.split('-')[0];
    return `13:1001,14:${now},3:${this.sessionTimestamp}-${uniqueIdShort},12:VKEY_DISABLED`;
  }

  /**
   * Calculate X-E3 (MD5 of request body)
   * For GET requests, use MD5 of empty string: d41d8cd98f00b204e9800998ecf8427e
   */
  private calculateXE3(body?: object): string {
    if (!body) {
      return 'd41d8cd98f00b204e9800998ecf8427e';
    }
    const bodyStr = JSON.stringify(body);
    return crypto.createHash('md5').update(bodyStr).digest('hex');
  }

  /**
   * Get default headers for auth requests
   */
  private getDefaultHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'X-AppId': this.deviceConfig.appId,
      'X-AppVersion': this.deviceConfig.appVersion,
      'X-DeviceOS': this.deviceConfig.deviceOs,
      'X-PhoneMake': this.deviceConfig.phoneMake,
      'X-PhoneModel': this.deviceConfig.phoneModel,
      'X-Platform': this.deviceConfig.platform,
      'X-PushTokenType': this.deviceConfig.pushTokenType,
      'X-UniqueId': this.deviceConfig.uniqueId,
      'X-Session-ID': this.deviceConfig.sessionId,
      'X-User-Type': 'customer',
      'X-Updater': '1',
      'X-M1': this.generateXM1(),
      'X-E2': this.deviceConfig.xE2 || DEFAULT_X_E2,
      'Gojek-Country-Code': 'ID',
      'Gojek-Timezone': 'Asia/Jakarta',
      'X-User-Locale': 'en_ID',
      'Accept-Language': 'en-ID',
      'X-AuthSDK-Version': '3.16.1',
      'X-CVSDK-Version': '1.0.83',
    };

    if (this.deviceConfig.deviceToken) {
      headers['X-DeviceToken'] = this.deviceConfig.deviceToken;
    }

    return headers;
  }

  /**
   * Step 1: Get available login methods for a phone number
   * Returns verification_id and available methods (goto_pin, otp_sms, otp_wa, otp_email)
   */
  async getLoginMethods(
    phoneNumber: string,
    countryCode: string = '+62',
    signatureHeaders?: { X_E1: string }
  ): Promise<LoginMethodsResponse> {
    const body = {
      phone_number: phoneNumber,
      email: '',
      client_id: this.clientId,
      country_code: countryCode,
      client_secret: this.clientSecret,
    };

    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Content-Type': 'application/json',
      'X-E3': this.calculateXE3(body),
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    const response = await this.axios.post<LoginMethodsResponse>(
      '/goto-auth/login/methods',
      body,
      { headers }
    );

    return response.data;
  }

  /**
   * Step 2: Initiate verification (PIN or OTP)
   * For PIN: verification_method = 'goto_pin', flow = 'login_1fa'
   * For OTP: verification_method = 'otp_sms' or 'otp_wa', flow = 'login_1fa'
   */
  async initiateVerification(
    verificationId: string,
    verificationMethod: 'goto_pin' | 'otp_sms' | 'otp_wa' | 'otp_email',
    phoneNumber: string,
    countryCode: string = '+62',
    flow: string = 'login_1fa',
    signatureHeaders?: { X_E1: string }
  ): Promise<CVSInitiateResponse> {
    const body = {
      verification_method: verificationMethod,
      is_multiple_method: true,
      phone_number: phoneNumber,
      client_secret: this.clientSecret,
      verification_id: verificationId,
      flow: flow,
      country_code: countryCode,
      client_id: this.clientId,
    };

    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Content-Type': 'application/json',
      'X-E3': this.calculateXE3(body),
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    const response = await this.axios.post<CVSInitiateResponse>(
      '/cvs/v1/initiate',
      body,
      { headers }
    );

    return response.data;
  }

  /**
   * Step 3: Verify PIN or OTP
   * 
   * For PIN: data = { challenge_id, validation_jwt }
   *   - validation_jwt is an RS256-signed JWT generated client-side by the app
   *   - We cannot generate this without the app's private key
   * 
   * For OTP: data = { otp, otp_token }
   *   - otp is the 4-digit code received via SMS/WhatsApp
   *   - otp_token is from initiateVerification response
   */
  async verifyCode(
    verificationId: string,
    verificationMethod: 'goto_pin' | 'otp_sms' | 'otp_wa' | 'otp_email',
    data: { challenge_id: string; validation_jwt: string } | { otp: string; otp_token: string },
    flow: string = 'login_1fa',
    signatureHeaders?: { X_E1: string }
  ): Promise<CVSVerifyResponse> {
    const body = {
      flow: flow,
      client_id: this.clientId,
      verification_id: verificationId,
      client_secret: this.clientSecret,
      verification_method: verificationMethod,
      data: data,
    };

    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Content-Type': 'application/json',
      'X-E3': this.calculateXE3(body),
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    const response = await this.axios.post<CVSVerifyResponse>(
      '/cvs/v1/verify',
      body,
      { headers }
    );

    return response.data;
  }

  /**
   * Step 4: Get account list with verification token
   * Returns 1fa_token needed for final token exchange
   */
  async getAccountList(
    verificationToken: string,
    signatureHeaders?: { X_E1: string }
  ): Promise<AccountListResponse> {
    const body = {
      client_secret: this.clientSecret,
      client_id: this.clientId,
    };

    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Content-Type': 'application/json',
      'X-E3': this.calculateXE3(body),
      'Verification-Token': `Bearer ${verificationToken}`,
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    const response = await this.axios.post<AccountListResponse>(
      '/goto-auth/accountlist',
      body,
      { headers }
    );

    return response.data;
  }

  /**
   * Step 5: Exchange verification token for access token
   * grant_type: 'cvs' for PIN/OTP flow, 'auth_code' for SSO flow
   */
  async exchangeToken(
    token: string,
    accountId: string,
    grantType: 'cvs' | 'auth_code' | 'onetap' = 'cvs',
    signatureHeaders?: { X_E1: string }
  ): Promise<TokenExchangeResponse> {
    const body = {
      token: token,
      grant_type: grantType,
      client_id: this.clientId,
      account_id: accountId,
      client_secret: this.clientSecret,
    };

    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Content-Type': 'application/json',
      'X-E3': this.calculateXE3(body),
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    const response = await this.axios.post<TokenExchangeResponse>(
      '/goto-auth/token',
      body,
      { headers }
    );

    return response.data;
  }

  /**
   * SSO Login - Device-based authentication for trusted devices
   * Returns list of accounts registered on this device and an auth_code
   * NOTE: Only works on devices that have been previously logged in
   */
  async ssoLogin(signatureHeaders?: { X_E1: string }): Promise<SSOLoginResponse> {
    const body = {
      host_device_id: this.deviceConfig.uniqueId,
      authorizer_id: DEFAULT_AUTHORIZER_ID,
      client_secret: this.clientSecret,
      client_device_id: this.deviceConfig.uniqueId,
      sha_key: this.deviceConfig.appId,
    };

    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Content-Type': 'application/json',
      'X-E3': this.calculateXE3(body),
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    const response = await this.axios.post<SSOLoginResponse>(
      '/goto-auth/sso/login',
      body,
      { headers }
    );

    return response.data;
  }

  /**
   * Logout - Invalidate current session
   */
  async logout(accessToken: string, signatureHeaders?: { X_E1: string }): Promise<void> {
    const headers: Record<string, string> = {
      ...this.getDefaultHeaders(),
      'Authorization': `Bearer ${accessToken}`,
      'X-E3': 'd41d8cd98f00b204e9800998ecf8427e',
    };

    if (signatureHeaders?.X_E1) {
      headers['X-E1'] = signatureHeaders.X_E1;
    }

    await this.axios.delete('/goto-auth/token', { headers });
  }

  /**
   * Get device config (for debugging)
   */
  getDeviceConfig(): DeviceConfig {
    return { ...this.deviceConfig };
  }
}

// ==================== Exports ====================

export default AuthApi;
