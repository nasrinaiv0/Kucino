import assert from 'node:assert/strict'
import { X509Certificate } from 'node:crypto'
import { test } from 'node:test'
import { APPLE_ROOTS } from '../../apps/api/shop/signed.ts'

/**
 * "Apple Root CA - G3", the public certificate, as the npm package @foxy.io/apple-pay-decrypt 2.0.1
 * carries it (AppleRootCA-G3.pem; read on 29 December 2026). Apple's own page could not be opened
 * from the machine this was written on, so this is a second source and not Apple's word: compare
 * the fingerprint once with https://www.apple.com/certificateauthority/ before the shop is opened.
 */
const G3 = [
  'MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAt',
  'IEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5j',
  'LjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBs',
  'ZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQK',
  'DApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc',
  '3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dv',
  'MVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB',
  '/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZL',
  'uN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+Yhi',
  'dDkLF1vLUagM6BgD56KyKA==',
].join('')

test('the pinned root is the certificate named Apple Root CA - G3, and no other', () => {
  const root = new X509Certificate(Buffer.from(G3, 'base64'))
  assert.match(root.subject, /^CN=Apple Root CA - G3$/m)
  assert.match(root.subject, /^O=Apple Inc\.$/m)
  assert.equal(root.ca, true)
  // It signs itself, and runs until 2039.
  assert.equal(root.verify(root.publicKey), true)
  assert.equal(new Date(root.validTo).getUTCFullYear(), 2039)
  assert.deepEqual(APPLE_ROOTS, [root.fingerprint256.replaceAll(':', '').toLowerCase()])
})
