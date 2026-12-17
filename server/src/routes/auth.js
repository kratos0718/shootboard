import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth, requireAuth, signToken } from '../middleware/auth.js';
import { loginSchema, registerSchema } from '../validators/schemas.js';
import { HttpError } from '../lib/httpError.js';

const router = Router();

// The login page uses this to decide whether to show "set up the studio".
router.get('/setup-status', async (req, res) => {
  const users = await User.countDocuments();
  res.json({ needsSetup: users === 0 });
});

// The very first account can be created by anyone (that is the studio owner
// setting things up). After that, only a signed-in team member can add accounts.
router.post('/register', optionalAuth, validate(registerSchema), async (req, res) => {
  const users = await User.countDocuments();
  if (users > 0 && !req.user) {
    throw new HttpError(403, 'Ask a signed-in team member to add your account');
  }

  const { name, email, password } = req.valid.body;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash });

  // Someone adding a colleague stays signed in as themselves, so only the
  // first-time setup gets a token back.
  res.status(201).json(req.user ? { user } : { user, token: signToken(user) });
});

router.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email });
  // Same message for an unknown email and a wrong password, so the form does
  // not reveal which emails have accounts.
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new HttpError(401, 'Email or password is incorrect');

  res.json({ user, token: signToken(user) });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(401, 'Please sign in');
  res.json({ user });
});

export default router;
