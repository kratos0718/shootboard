import { Router } from 'express';
import { Crew } from '../models/Crew.js';
import { validate } from '../middleware/validate.js';
import { crewCreateSchema, crewUpdateSchema, idParamSchema } from '../validators/schemas.js';
import { HttpError } from '../lib/httpError.js';

const router = Router();

// GET /api/crew?active=true lists only people who can be booked.
router.get('/', async (req, res) => {
  const filter = req.query.active === 'true' ? { active: true } : {};
  const crew = await Crew.find(filter).sort({ active: -1, name: 1 });
  res.json(crew);
});

router.post('/', validate(crewCreateSchema), async (req, res) => {
  const member = await Crew.create(req.valid.body);
  res.status(201).json(member);
});

// There is no DELETE: set active to false instead (see the Crew model).
router.patch('/:id', validate(idParamSchema, 'params'), validate(crewUpdateSchema), async (req, res) => {
  const member = await Crew.findByIdAndUpdate(req.valid.params.id, req.valid.body, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!member) throw new HttpError(404, 'Crew member not found');
  res.json(member);
});

export default router;
