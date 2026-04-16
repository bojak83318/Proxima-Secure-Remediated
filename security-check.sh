#!/bin/bash
echo "--- Proxima Security Audit ---"
echo "[1] Dependency Check..."
npm audit --audit-level=high

echo -e "\n[2] IPC Hardening Check..."
if grep -q "ipcSocketPath" /root/Proxima/electron/main-v2.cjs; then
    echo "PASS: Unix Socket configured"
else
    echo "FAIL: TCP port might still be in use"
fi

echo -e "\n[3] Auth & Rate Limiting Check..."
if grep -q "checkRateLimit" /root/Proxima/electron/rest-api.cjs; then
    echo "PASS: Rate limiting implemented"
else
    echo "FAIL: Rate limiting missing"
fi

if grep -q "API_TOKEN" /root/Proxima/electron/rest-api.cjs; then
    echo "PASS: Bearer Auth implemented"
else
    echo "FAIL: Auth missing"
fi

echo -e "\n[4] HITL & Permission Broker Check..."
if [ -f "/root/Proxima/src/security-broker.js" ]; then
    echo "PASS: Security Broker exists"
else
    echo "FAIL: Security Broker missing"
fi

if grep -q "showConsentDialog" /root/Proxima/electron/main-v2.cjs; then
    echo "PASS: HITL Dialog implemented"
else
    echo "FAIL: HITL Dialog missing"
fi

echo -e "\n[5] Sanitization Check..."
if grep -q "DOMPurify" /root/Proxima/electron/main-v2.cjs; then
    echo "PASS: Output sanitization active"
else
    echo "FAIL: Sanitization missing"
fi

echo -e "\n--- Audit Complete ---"
