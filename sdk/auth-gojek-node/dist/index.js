"use strict";
/**
 * Gojek Authentication SDK
 * Handles authentication via accounts.goto-products.com
 *
 * Based on captured iOS traffic from Gojek app v5.57.1
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthApi = exports.DEFAULT_AUTHORIZER_ID = exports.DEFAULT_CLIENT_SECRET = exports.DEFAULT_CLIENT_ID = exports.BASE_PATH = void 0;
exports.createIOSDeviceConfig = createIOSDeviceConfig;
exports.createAndroidDeviceConfig = createAndroidDeviceConfig;
const axios_1 = __importDefault(require("axios"));
// Base URL for authentication
exports.BASE_PATH = 'https://accounts.goto-products.com';
// Default credentials
exports.DEFAULT_CLIENT_ID = 'gojek:consumer:app';
exports.DEFAULT_CLIENT_SECRET = 'pGwQ7oi8bKqqwvid09UrjqpkMEHklb';
exports.DEFAULT_AUTHORIZER_ID = 'gopay:consumer:app';
/**
 * Create default device config for iOS
 */
function createIOSDeviceConfig() {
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
function createAndroidDeviceConfig() {
    const generateHexId = () => {
        return Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('').toUpperCase();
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
// ==================== Auth API Class ====================
/**
 * Gojek Authentication API
 */
class AuthApi {
    constructor(deviceConfig, clientId = exports.DEFAULT_CLIENT_ID, clientSecret = exports.DEFAULT_CLIENT_SECRET, basePath = exports.BASE_PATH) {
        this.deviceConfig = deviceConfig || createIOSDeviceConfig();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.axios = axios_1.default.create({
            baseURL: basePath,
            timeout: 30000,
        });
    }
    /**
     * Get default headers for all requests
     */
    getDefaultHeaders() {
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
    mergeHeaders(extra) {
        return {
            ...this.getDefaultHeaders(),
            ...extra,
        };
    }
    /**
     * SSO Login - Device-based authentication
     * Returns list of accounts registered on this device and an auth_code
     */
    async ssoLogin() {
        const request = {
            host_device_id: this.deviceConfig.uniqueId,
            authorizer_id: exports.DEFAULT_AUTHORIZER_ID,
            client_secret: this.clientSecret,
            client_device_id: this.deviceConfig.uniqueId,
            sha_key: this.deviceConfig.appId,
        };
        const response = await this.axios.post('/goto-auth/sso/login', request, { headers: this.mergeHeaders() });
        return response.data;
    }
    /**
     * Login Methods - Check if phone number is registered
     * Returns available verification methods (otp_sms, otp_wa)
     */
    async loginMethods(phoneNumber, countryCode = '+62') {
        const request = {
            email: '',
            client_id: this.clientId,
            country_code: countryCode,
            client_secret: this.clientSecret,
            phone_number: phoneNumber,
        };
        const response = await this.axios.post('/goto-auth/login/methods', request, { headers: this.mergeHeaders() });
        return response.data;
    }
    /**
     * CVS Initiate - Request OTP via SMS or WhatsApp
     */
    async requestOTP(phoneNumber, verificationId, method = 'otp_sms', countryCode = '+62', flow = 'login') {
        const request = {
            flow,
            client_id: this.clientId,
            verification_id: verificationId,
            verification_method: method,
            country_code: countryCode,
            phone_number: phoneNumber,
            client_secret: this.clientSecret,
        };
        const response = await this.axios.post('/cvs/v1/initiate', request, { headers: this.mergeHeaders() });
        return response.data;
    }
    /**
     * CVS Verify - Submit OTP code
     */
    async verifyOTP(otp, otpToken, verificationId) {
        const request = {
            client_id: this.clientId,
            verification_id: verificationId,
            otp_token: otpToken,
            otp,
            client_secret: this.clientSecret,
        };
        const response = await this.axios.post('/cvs/v1/verify', request, { headers: this.mergeHeaders() });
        return response.data;
    }
    /**
     * Token Exchange - Exchange auth_code for access_token
     */
    async exchangeToken(authCode, accountId) {
        const request = {
            client_id: this.clientId,
            account_id: accountId,
            client_secret: this.clientSecret,
            grant_type: 'auth_code',
            token: authCode,
        };
        const response = await this.axios.post('/goto-auth/token', request, { headers: this.mergeHeaders() });
        return response.data;
    }
    /**
     * Refresh Token - Get new access token using refresh token
     */
    async refreshToken(refreshToken) {
        const request = {
            client_id: this.clientId,
            client_secret: this.clientSecret,
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
        };
        const response = await this.axios.post('/goto-auth/token', request, { headers: this.mergeHeaders() });
        return response.data;
    }
    /**
     * Logout - Invalidate current session
     */
    async logout(accessToken) {
        const headers = this.mergeHeaders(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {});
        await this.axios.delete('/goto-auth/token', { headers });
    }
    /**
     * Full login flow - Request OTP, verify OTP, get access token
     */
    async login(phoneNumber, otpCallback) {
        var _a, _b, _c, _d;
        // Step 1: Check login methods
        const methodsResponse = await this.loginMethods(phoneNumber);
        if (!methodsResponse.success || !methodsResponse.data) {
            throw new Error(((_b = (_a = methodsResponse.errors) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.message) || 'Failed to get login methods');
        }
        const { methods, verification_id } = methodsResponse.data;
        // Step 2: Let user choose method and get OTP
        const otp = await otpCallback(methods, verification_id);
        // Step 3: Request OTP
        const initiateResponse = await this.requestOTP(phoneNumber, verification_id, methods.includes('otp_sms') ? 'otp_sms' : methods[0]);
        if (!initiateResponse.success) {
            throw new Error('Failed to request OTP');
        }
        // Step 4: Verify OTP
        const verifyResponse = await this.verifyOTP(otp, initiateResponse.data.otp_token, verification_id);
        if (!verifyResponse.success || !verifyResponse.data) {
            throw new Error(((_d = (_c = verifyResponse.errors) === null || _c === void 0 ? void 0 : _c[0]) === null || _d === void 0 ? void 0 : _d.message) || 'OTP verification failed');
        }
        // Step 5: Exchange auth code for access token
        const tokenResponse = await this.exchangeToken(verifyResponse.data.auth_code, verifyResponse.data.account_id);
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
exports.AuthApi = AuthApi;
// ==================== Exports ====================
exports.default = AuthApi;
