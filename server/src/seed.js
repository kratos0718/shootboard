// Fills the database with a realistic month of studio work, relative to today,
// so the dashboard has something to show. It deletes existing data first.
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { User } from './models/User.js';
import { Crew } from './models/Crew.js';
import { Booking } from './models/Booking.js';
import { addDays, today } from './lib/dates.js';
import { TRANSITIONS, deliveryDueDate } from './lib/rules.js';

const DEMO_PASSWORD = 'Password123';

// The path a booking takes to reach a status, used to build its history.
function pathTo(status) {
  if (status === 'cancelled') return ['enquiry', 'cancelled'];
  const order = ['enquiry', 'confirmed', 'shot', 'editing', 'delivered'];
  return order.slice(0, order.indexOf(status) + 1);
}

function history(status, eventDate, by) {
  const steps = pathTo(status);
  return steps.map((to, i) => {
    const from = i === 0 ? null : steps[i - 1];
    if (from && !TRANSITIONS[from].includes(to)) throw new Error(`bad seed path ${from} -> ${to}`);
    // Enquiry and confirmation come weeks before the event; shot is the event
    // day; editing and delivery follow a week apart.
    const at = i < 2 ? addDays(eventDate, -30 + i * 5) : addDays(eventDate, (i - 2) * 7);
    return { from, to, at, by, note: '' };
  });
}

async function seed() {
  await mongoose.connect(config.mongoUri);
  await Promise.all([User.deleteMany({}), Crew.deleteMany({}), Booking.deleteMany({})]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const [owner] = await User.create([
    { name: 'Studio Admin', email: 'admin@shootboard.test', passwordHash },
    { name: 'Front Desk', email: 'desk@shootboard.test', passwordHash },
  ]);

  const crew = await Crew.create([
    { name: 'Ravi Kumar', role: 'photographer', phone: '9848012345' },
    { name: 'Lakshmi Devi', role: 'photographer', phone: '9849023456' },
    { name: 'Sandeep Varma', role: 'videographer', phone: '9866034567' },
    { name: 'Kiran Babu', role: 'assistant', phone: '9701045678' },
    { name: 'Mahesh Reddy', role: 'photographer', phone: '9912056789', active: false },
  ]);
  const [ravi, lakshmi, sandeep, kiran] = crew.map((member) => member._id);

  const day = today();
  const rows = [
    ['Anil & Divya', 'wedding', 2, 'full_day', 'Sri Venkateswara Kalyana Mandapam, Gajuwaka', [ravi, sandeep, kiran], 'confirmed'],
    ['Meghana (1st birthday)', 'birthday', 3, 'evening', 'Hotel banquet hall, Dwaraka Nagar', [lakshmi], 'confirmed'],
    ['Pavan & Sravya', 'engagement', 3, 'morning', 'Community hall, MVP Colony', [], 'enquiry'],
    ['Teja & Harika', 'pre_wedding', 5, 'morning', 'RK Beach and Kailasagiri', [ravi], 'confirmed'],
    ['Coastal Pharma annual meet', 'corporate', 12, 'morning', 'Conference centre, Rushikonda', [], 'enquiry'],
    ['Srinivas & Keerthi', 'wedding', 18, 'full_day', 'Function hall, Madhurawada', [lakshmi, sandeep], 'confirmed'],
    ['Rahul & Anusha', 'wedding', -50, 'full_day', 'Kalyana Mandapam, Seethammadhara', [ravi, sandeep], 'editing'],
    ['Aarav (5th birthday)', 'birthday', -20, 'evening', 'Residence, Akkayyapalem', [lakshmi], 'shot'],
    ['Vamsi & Lavanya', 'engagement', -10, 'morning', 'Hotel lawn, Beach Road', [ravi], 'editing'],
    ['Naveen & Priya', 'wedding', -70, 'full_day', 'Kalyana Mandapam, Gajuwaka', [ravi, lakshmi, sandeep], 'delivered'],
    ['Vizag Startup Meetup', 'corporate', -30, 'evening', 'Co-working space, Siripuram', [kiran], 'delivered'],
    ['Sai Charan (birthday)', 'birthday', 8, 'evening', 'Residence, Pendurthi', [], 'cancelled'],
    ['Karthik & Bhavya', 'pre_wedding', -2, 'morning', 'Araku Valley', [lakshmi, kiran], 'shot'],
    ['Housewarming, Rao family', 'other', 9, 'morning', 'New house, PM Palem', [ravi], 'confirmed'],
  ];

  await Booking.insertMany(
    rows.map(([clientName, eventType, offset, slot, venue, crewIds, status], i) => {
      const eventDate = addDays(day, offset);
      return {
        clientName,
        clientPhone: `98480${String(10000 + i * 137).slice(-5)}`,
        eventType,
        eventDate,
        slot,
        venue,
        crew: crewIds,
        status,
        deliveryDue: deliveryDueDate(eventType, eventDate),
        history: history(status, eventDate, owner._id),
        createdBy: owner._id,
      };
    }),
  );

  console.log(`Seeded ${rows.length} bookings and ${crew.length} crew members.`);
  console.log(`Sign in with admin@shootboard.test / ${DEMO_PASSWORD}`);
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
