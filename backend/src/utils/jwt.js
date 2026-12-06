const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signToken(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    tokenVersion: user.token_version ?? 1,
  };

  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    issuer: 'campulse-api',
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, {
    issuer: 'campulse-api',
  });
}

module.exports = {
  signToken,
  verifyToken,
};
