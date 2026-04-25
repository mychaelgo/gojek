require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
const crypto = require('crypto');
const { TokenApi } = require('../../../sdk/goid-gojek-node/dist');

const tokenAPI = new TokenApi();

// Read configuration from environment variables with sensible fallbacks
const config = {
    clientId: process.env.GOJEK_CLIENT_ID || 'gojek:consumer:app',
    clientSecret: process.env.GOJEK_CLIENT_SECRET,
    phoneNumber: process.env.GOJEK_PHONE_NUMBER,
    appVersion: process.env.GOJEK_APP_VERSION || '5.57.2',
    appId: process.env.GOJEK_APP_ID || 'com.gojek.app',
    deviceOs: process.env.GOJEK_DEVICE_OS || 'Android,10',
    phoneMake: process.env.GOJEK_PHONE_MAKE || 'Samsung',
    phoneModel: process.env.GOJEK_PHONE_MODEL || 'GT-S7500',
    platform: process.env.GOJEK_PLATFORM || 'Android',
    pushTokenType: process.env.GOJEK_PUSH_TOKEN_TYPE || 'FCM',
    uniqueId: process.env.GOJEK_UNIQUE_ID || crypto.randomBytes(8).toString('hex'),
};

if (!config.clientSecret) {
    console.error('Error: GOJEK_CLIENT_SECRET is required. Set it in .env file.');
    console.error('Obtain it by decompiling the latest Gojek APK (apktool/jadx).');
    process.exit(1);
}

if (!config.phoneNumber) {
    console.error('Error: GOJEK_PHONE_NUMBER is required. Set it in .env file.');
    process.exit(1);
}

const defaultHeaders = {
    xAppid: config.appId,
    xAppversion: config.appVersion,
    xDeviceos: config.deviceOs,
    xPhonemake: config.phoneMake,
    xPhonemodel: config.phoneModel,
    xPlatform: config.platform,
    xPushtokentype: config.pushTokenType,
    xUniqueid: config.uniqueId,
    xUserType: 'customer'
};

const testLoginRequest = async () => {
    try {
        const loginResponse = await tokenAPI.loginRequest({
            ...defaultHeaders,
            loginRequestBody: {
                client_id: config.clientId,
                client_secret: config.clientSecret,
                country_code: '+62',
                login_type: 'otp_whatsapp',
                magic_link_ref: '',
                phone_number: config.phoneNumber
            }
        });

        console.log({ loginResponse: loginResponse.data });
        return loginResponse.data;
    } catch (error) {
        console.error('Login request failed:', error.response?.data || error.message);
    }
};

const testGenerateToken = async (otpToken, otp) => {
    try {
        const generateTokenResponse = await tokenAPI.generateToken({
            ...defaultHeaders,
            generateTokenRequest: {
                client_id: config.clientId,
                client_secret: config.clientSecret,
                data: {
                    otp: otp,
                    otp_token: otpToken
                },
                grant_type: 'otp',
                scopes: []
            }
        });

        console.log({ generateTokenResponse: generateTokenResponse.data });
        return generateTokenResponse.data;
    } catch (error) {
        console.error('Token generation failed:', error.response?.data || error.message);
    }
};

// Run login request
testLoginRequest();
// After receiving OTP, call: testGenerateToken('<otp_token_from_login>', '<otp_code>');
