/**
 * Gojek Authentication SDK
 * Handles authentication via accounts.goto-products.com
 *
 * Based on captured iOS traffic from Gojek app v5.57.1
 */
export declare const BASE_PATH = "https://accounts.goto-products.com";
export declare const DEFAULT_CLIENT_ID = "gojek:consumer:app";
export declare const DEFAULT_CLIENT_SECRET = "pGwQ7oi8bKqqwvid09UrjqpkMEHklb";
export declare const DEFAULT_AUTHORIZER_ID = "gopay:consumer:app";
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
export declare function createIOSDeviceConfig(): DeviceConfig;
/**
 * Create default device config for Android
 */
export declare function createAndroidDeviceConfig(): DeviceConfig;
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
    errors?: Array<{
        code: string;
        message: string;
    }>;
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
    errors?: Array<{
        code: string;
        message: string;
    }>;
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
    errors?: Array<{
        code: string;
        message: string;
    }>;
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
    errors?: Array<{
        code: string;
        message: string;
    }>;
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
    errors?: Array<{
        code: string;
        message: string;
    }>;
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
/**
 * Gojek Authentication API
 */
export declare class AuthApi {
    private axios;
    private deviceConfig;
    private clientId;
    private clientSecret;
    constructor(deviceConfig?: DeviceConfig, clientId?: string, clientSecret?: string, basePath?: string);
    /**
     * Get default headers for all requests
     */
    private getDefaultHeaders;
    /**
     * Merge headers with defaults
     */
    private mergeHeaders;
    /**
     * SSO Login - Device-based authentication
     * Returns list of accounts registered on this device and an auth_code
     */
    ssoLogin(): Promise<SSOLoginResponse>;
    /**
     * Login Methods - Check if phone number is registered
     * Returns available verification methods (otp_sms, otp_wa)
     */
    loginMethods(phoneNumber: string, countryCode?: string): Promise<LoginMethodsResponse>;
    /**
     * CVS Initiate - Request OTP via SMS or WhatsApp
     */
    requestOTP(phoneNumber: string, verificationId: string, method?: 'otp_sms' | 'otp_wa', countryCode?: string, flow?: 'login' | 'signup'): Promise<CVSInitiateResponse>;
    /**
     * CVS Verify - Submit OTP code
     */
    verifyOTP(otp: string, otpToken: string, verificationId: string): Promise<CVSVerifyResponse>;
    /**
     * Token Exchange - Exchange auth_code for access_token
     */
    exchangeToken(authCode: string, accountId: string): Promise<TokenExchangeResponse>;
    /**
     * Refresh Token - Get new access token using refresh token
     */
    refreshToken(refreshToken: string): Promise<TokenExchangeResponse>;
    /**
     * Logout - Invalidate current session
     */
    logout(accessToken?: string): Promise<void>;
    /**
     * Full login flow - Request OTP, verify OTP, get access token
     */
    login(phoneNumber: string, otpCallback: (methods: string[], verificationId: string) => Promise<string>): Promise<{
        accessToken: string;
        refreshToken?: string;
        accountId: string;
    }>;
}
export default AuthApi;
