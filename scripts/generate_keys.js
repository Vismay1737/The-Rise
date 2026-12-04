const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

const escapedPriv = privateKey.trim().replace(/\r?\n/g, '\\n');
const escapedPub = publicKey.trim().replace(/\r?\n/g, '\\n');

if (process.argv.includes('--write')) {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    console.error('.env not found at', envPath);
    process.exit(1);
  }
  let content = fs.readFileSync(envPath, 'utf8');
  content = content.replace(/^ED25519_PRIVATE_KEY_PEM=.*$/m, `ED25519_PRIVATE_KEY_PEM="${escapedPriv}"`);
  content = content.replace(/^ED25519_PUBLIC_KEY_PEM=.*$/m, `ED25519_PUBLIC_KEY_PEM="${escapedPub}"`);
  fs.writeFileSync(envPath, content, 'utf8');
  console.log('Updated .env with freshly generated Ed25519 keypair.');
} else {
  console.log(`ED25519_PRIVATE_KEY_PEM="${escapedPriv}"`);
  console.log(`ED25519_PUBLIC_KEY_PEM="${escapedPub}"`);
}
