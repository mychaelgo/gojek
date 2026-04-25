/**
 * Gojek Authentication SDK
 * Handles authentication via accounts.goto-products.com
 * 
 * Based on captured iOS traffic from Gojek app v5.57.1
 */

import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';

// Base URL for authentication
export const BASE_PATH = 'https://accounts.goto-products.com';

// Default credentials
export const DEFAULT_CLIENT_ID = 'gojek:consumer:app';
export const DEFAULT_CLIENT_SECRET = 'pGwQ7oi8bKqqwvid09UrjqpkMEHklb';
export const DEFAULT_AUTHORIZER_ID = 'gopay:consumer:app';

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
    phoneModel: 'iPhone',
    platform: 'iOS',
    pushTokenType: 'APN',
    uniqueId: generateUUID(),
    sessionId: generateUUID(),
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

/**
 * SSO Login Request
 */
export interface SSOLoginRequest {
  host_device_id: string;
  authorizer_id: string;
  client_secret: string;
  client_device_id: string;
  sha_key: string;
}

/**
 * SSO Login Response
 */
export interface SSOLoginResponse {
  data: {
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

/**
 * Login Methods Request
 */
export interface LoginMethodsRequest {
  email?: string;
  client_id: string;
  country_code: string;
  client_secret: string;
  phone_number: string;
}

/**
 * Login Methods Response
 */
export interface LoginMethodsResponse {
  data?: {
    methods: string[];
    verification_id: string;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

/**
 * CVS Initiate Request (Request OTP)
 */
export interface CVSInitiateRequest {
  flow: string;
  client_id: string;
  verification_id: string;
  verification_method: string;
  country_code: string;
  phone_number: string;
  client_secret: string;
}

/**
 * CVS Initiate Response
 */
export interface CVSInitiateResponse {
  data: {
    otp_token: string;
    otp_length: number;
    retry_timer_in_seconds: number[];
    metadata: {
      phone: string;
    };
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

/**
 * CVS Verify Request (Submit OTP)
 */
export interface CVSVerifyRequest {
  client_id: string;
  verification_id: string;
  otp_token: string;
  otp: string;
  client_secret: string;
}

/**
 * CVS Verify Response
 */
export interface CVSVerifyResponse {
  data?: {
    auth_code: string;
    account_id: string;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

/**
 * Token Exchange Request
 */
export interface TokenExchangeRequest {
  client_id: string;
  account_id: string;
  client_secret: string;
  grant_type: string;
  token: string;
}

/**
 * Token Exchange Response
 */
export interface TokenExchangeResponse {
  data: {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
  success: boolean;
  errors?: Array<{ code: string; message: string }>;
}

/**
 * Refresh Token Request
 */
export interface RefreshTokenRequest {
  client_id: string;
  client_secret: string;
  grant_type: string;
  refresh_token: string;
}

// ==================== Auth API Class ====================

/**
 * Gojek Authentication API
 */
export class AuthApi {
  private axios: AxiosInstance;
  private deviceConfig: DeviceConfig;
  private clientId: string;
  private clientSecret: string;

  constructor(
    deviceConfig?: DeviceConfig,
    clientId: string = DEFAULT_CLIENT_ID,
    clientSecret: string = DEFAULT_CLIENT_SECRET,
    basePath: string = BASE_PATH
  ) {
    this.deviceConfig = deviceConfig || createIOSDeviceConfig();
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    
    this.axios = axios.create({
      baseURL: basePath,
      timeout: 30000,
    });
  }

  /**
   * Get default headers for all requests
   */
  private getDefaultHeaders(): Record<string, string> {
    return {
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
      'Content-Type': 'application/json',
    };
  }

  /**
   * Merge headers with defaults
   */
  private mergeHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      ...this.getDefaultHeaders(),
      ...extra,
    };
  }

  /**
   * SSO Login - Device-based authentication
   * Returns list of accounts registered on this device and an auth_code
   */
  async ssoLogin(): Promise<SSOLoginResponse> {
    const request: SSOLoginRequest = {
      host_device_id: this.deviceConfig.uniqueId,
      authorizer_id: DEFAULT_AUTHORIZER_ID,
      client_secret: this.clientSecret,
      client_device_id: this.deviceConfig.uniqueId,
      sha_key: this.deviceConfig.appId,
    };

    const response = await this.axios.post<SSOLoginResponse>(
      '/goto-auth/sso/login',
      request,
      { headers: this.mergeHeaders() }
    );

    return response.data;
  }

  /**
   * Login Methods - Check if phone number is registered
   * Returns available verification methods (otp_sms, otp_wa)
   */
  async loginMethods(phoneNumber: string, countryCode: string = '+62'): Promise<LoginMethodsResponse> {
    const request: LoginMethodsRequest = {
      email: '',
      client_id: this.clientId,
      country_code: countryCode,
      client_secret: this.clientSecret,
      phone_number: phoneNumber,
    };

    const response = await this.axios.post<LoginMethodsResponse>(
      '/goto-auth/login/methods',
      request,
      { headers: this.mergeHeaders() }
    );

    return response.data;
  }

  /**
   * CVS Initiate - Request OTP via SMS or WhatsApp
   */
  async requestOTP(
    phoneNumber: string,
    verificationId: string,
    method: 'otp_sms' | 'otp_wa' = 'otp_sms',
    countryCode: string = '+62',
    flow: 'login' | 'signup' = 'login'
  ): Promise<CVSInitiateResponse> {
    const request: CVSInitiateRequest = {
      flow,
      client_id: this.clientId,
      verification_id: verificationId,
      verification_method: method,
      country_code: countryCode,
      phone_number: phoneNumber,
      client_secret: this.clientSecret,
    };

    const response = await this.axios.post<CVSInitiateResponse>(
      '/cvs/v1/initiate',
      request,
      { headers: this.mergeHeaders() }
    );

    return response.data;
  }

  /**
   * CVS Verify - Submit OTP code
   */
  async verifyOTP(
    otp: string,
    otpToken: string,
    verificationId: string
  ): Promise<CVSVerifyResponse> {
    const request: CVSVerifyRequest = {
      client_id: this.clientId,
      verification_id: verificationId,
      otp_token: otpToken,
      otp,
      client_secret: this.clientSecret,
    };

    const response = await this.axios.post<CVSVerifyResponse>(
      '/cvs/v1/verify',
      request,
      { headers: this.mergeHeaders() }
    );

    return response.data;
  }

  /**
   * Token Exchange - Exchange auth_code for access_token
   */
  async exchangeToken(authCode: string, accountId: string): Promise<TokenExchangeResponse> {
    const request: TokenExchangeRequest = {
      client_id: this.clientId,
      account_id: accountId,
      client_secret: this.clientSecret,
      grant_type: 'auth_code',
      token: authCode,
    };

    const response = await this.axios.post<TokenExchangeResponse>(
      '/goto-auth/token',
      request,
      { headers: this.mergeHeaders() }
    );

    return response.data;
  }

  /**
   * Refresh Token - Get new access token using refresh token
   */
  async refreshToken(refreshToken: string): Promise<TokenExchangeResponse> {
    const request: RefreshTokenRequest = {
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    };

    const response = await this.axios.post<TokenExchangeResponse>(
      '/goto-auth/token',
      request,
      { headers: this.mergeHeaders() }
    );

    return response.data;
  }

  /**
   * Logout - Invalidate current session
   */
  async logout(accessToken?: string): Promise<void> {
    const headers = this.mergeHeaders(
      accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}
    );

    await this.axios.delete('/goto-auth/token', { headers });
  }

  /**
   * Full login flow - Request OTP, verify OTP, get access token
   */
  async login(
    phoneNumber: string,
    otpCallback: (methods: string[], verificationId: string) => Promise<string>
  ): Promise<{ accessToken: string; refreshToken?: string; accountId: string }> {
    // Step 1: Check login methods
    const methodsResponse = await this.loginMethods(phoneNumber);
    
    if (!methodsResponse.success || !methodsResponse.data) {
      throw new Error(methodsResponse.errors?.[0]?.message || 'Failed to get login methods');
    }

    const { methods, verification_id } = methodsResponse.data;

    // Step 2: Let user choose method and get OTP
    const otp = await otpCallback(methods, verification_id);

    // Step 3: Request OTP
    const initiateResponse = await this.requestOTP(
      phoneNumber,
      verification_id,
      methods.includes('otp_sms') ? 'otp_sms' : methods[0] as 'otp_sms' | 'otp_wa'
    );

    if (!initiateResponse.success) {
      throw new Error('Failed to request OTP');
    }

    // Step 4: Verify OTP
    const verifyResponse = await this.verifyOTP(otp, initiateResponse.data.otp_token, verification_id);

    if (!verifyResponse.success || !verifyResponse.data) {
      throw new Error(verifyResponse.errors?.[0]?.message || 'OTP verification failed');
    }

    // Step 5: Exchange auth code for access token
    const tokenResponse = await this.exchangeToken(
      verifyResponse.data.auth_code,
      verifyResponse.data.account_id
    );

    if (!tokenResponse.success || !tokenResponse.data) {
      throw new Error('Failed to exchange token');
    }

    return {
      accessToken: tokenResponse.data.access_token,
      refreshToken: tokenResponse.data.refresh_token,
      accountId: verifyResponse.data.account_id,
    };
  }
}

// ==================== Exports ====================

export default AuthApi;
