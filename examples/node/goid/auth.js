/**
 * Gojek Authentication Example
 * 
 * Uses the new auth SDK (accounts.goto-products.com)
 * The old goid.gojekapi.com endpoints are deprecated.
 * 
 * Usage:
 *   1. Copy .env.example to .env and fill in your phone number
 *   2. Run: node auth.js
 *   3. Enter the OTP you receive via SMS/WhatsApp
 *   4. The access token will be printed to console
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });
const readline = require('readline');
const { AuthApi, createIOSDeviceConfig } = require('../../../sdk/auth-gojek-node/dist');

const config = {
    phoneNumber: process.env.GOJEK_PHONE_NUMBER,
    countryCode: process.env.GOJEK_COUNTRY_CODE || '+62',
};

if (!config.phoneNumber) {
    console.error('Error: GOJEK_PHONE_NUMBER is required. Set it in .env file.');
    console.error('Example: GOJEK_PHONE_NUMBER=81234567890 (without country code)');
    process.exit(1);
}

function prompt(question) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

async function main() {
    const deviceConfig = createIOSDeviceConfig();
    const auth = new AuthApi(deviceConfig);

    console.log('=== Gojek Authentication ===\n');
    console.log(`Phone: ${config.countryCode}${config.phoneNumber}`);
    console.log(`Device: ${deviceConfig.phoneMake} ${deviceConfig.phoneModel}`);
    console.log(`Platform: ${deviceConfig.platform}\n`);

    try {
        // Step 1: Check login methods
        console.log('[1/5] Checking login methods...');
        const methods = await auth.loginMethods(config.phoneNumber, config.countryCode);

        if (!methods.success || !methods.data) {
            console.error('Phone number not found:', methods.errors?.[0]?.message);
            process.exit(1);
        }

        console.log(`  Available methods: ${methods.data.methods.join(', ')}`);
        const verificationId = methods.data.verification_id;

        // Step 2: Choose OTP method
        let otpMethod = 'otp_sms';
        if (methods.data.methods.includes('otp_wa')) {
            const choice = await prompt('\nSend OTP via (1) SMS or (2) WhatsApp? [1]: ');
            if (choice === '2') otpMethod = 'otp_wa';
        }

        // Step 3: Request OTP
        console.log(`\n[2/5] Requesting OTP via ${otpMethod}...`);
        const otpResponse = await auth.requestOTP(
            config.phoneNumber,
            verificationId,
            otpMethod,
            config.countryCode
        );
        console.log(`  OTP sent! Length: ${otpResponse.data.otp_length} digits`);

        // Step 4: Enter OTP
        const otp = await prompt(`\nEnter the ${otpResponse.data.otp_length}-digit OTP: `);

        // Step 5: Verify OTP
        console.log('\n[3/5] Verifying OTP...');
        const verifyResponse = await auth.verifyOTP(otp, otpResponse.data.otp_token, verificationId);

        if (!verifyResponse.success || !verifyResponse.data) {
            console.error('OTP verification failed:', verifyResponse.errors?.[0]?.message);
            process.exit(1);
        }
        console.log('  OTP verified!');

        // Step 6: Exchange for access token
        console.log('\n[4/5] Exchanging auth code for access token...');
        const tokenResponse = await auth.exchangeToken(
            verifyResponse.data.auth_code,
            verifyResponse.data.account_id
        );

        if (!tokenResponse.success || !tokenResponse.data) {
            console.error('Token exchange failed:', tokenResponse.errors?.[0]?.message);
            process.exit(1);
        }

        console.log('\n[5/5] Authentication complete!\n');
        console.log('=== Tokens ===');
        console.log(`Access Token:  ${tokenResponse.data.access_token.substring(0, 50)}...`);
        if (tokenResponse.data.refresh_token) {
            console.log(`Refresh Token: ${tokenResponse.data.refresh_token.substring(0, 50)}...`);
        }
        console.log(`Account ID:    ${verifyResponse.data.account_id}`);
        console.log('\nSet GOJEK_ACCESS_TOKEN in your .env to use other API examples.');

    } catch (error) {
        console.error('\nAuthentication failed:', error.response?.data || error.message);
        process.exit(1);
    }
}

main();
