const jwt = require('jsonwebtoken');
const { verifyToken } = require('./src/middleware/auth.middleware');

const secret = 'super_secret_key_change_in_prod';
const token = jwt.sign({ id: 1, role: 'admin' }, secret, { expiresIn: '8h' });

const req = { headers: { authorization: `Bearer ${token}` } };
const res = {
  statusCode: null,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; console.log('res', this.statusCode, payload); },
};

verifyToken(req, res, () => {
  console.log('next called');
  console.log('req.user', req.user);
});
