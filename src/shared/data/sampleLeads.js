/**
 * Snapshot leads for the advisor queue (fictional). They carry a fixed engagement value and
 * last-activity time instead of a full event history. Snapshot time: QUEUE_NOW.
 */
import { ist, HOUR, DAY } from '../engine/time.js';

export const QUEUE_NOW = ist('2027-06-10T19:15');
const ago = (ms) => QUEUE_NOW - ms;

const lead = (id, name, owner, createdAgo, profile) => ({
  id, name, owner, phone: null, counsellor: null, createdAt: ago(createdAgo),
  profile: { ...profile, stageHistory: [], activity: [] },
});

export const SAMPLE_LEADS = [
  lead('lead-kabir', 'Kabir Rao', 'Rahul', 40 * DAY, { university: 'Imperial College London', course: 'MSc Artificial Intelligence', city: 'London', intake: 'Sep 2027', source: 'Counsellor referral', stage: 'cas', budget: 290, room: 'Studio', moveIn: '2027-09-10', buying: ['link', 'terms'], engagementFixed: 75, lastActivityFixed: ago(2 * HOUR) }),
  lead('lead-dev', 'Dev Patel', 'Neha', 70 * DAY, { university: 'University of Glasgow', course: 'MSc Finance', city: 'Glasgow', intake: 'Sep 2027', source: 'Website enquiry form', stage: 'visa_applied', budget: 190, room: 'En-suite', moveIn: '2027-09-05', buying: ['payment'], engagementFixed: 60, lastActivityFixed: ago(5 * HOUR) }),
  lead('lead-zoya', 'Zoya Khan', 'Rahul', 55 * DAY, { university: 'University of Birmingham', course: 'MSc Marketing', city: 'Birmingham', intake: 'Sep 2027', source: 'Counsellor referral', stage: 'deposit', budget: 170, room: 'Studio', decisionMaker: 'Parent', blockers: { parent: { status: 'open', since: ago(20 * HOUR), updated: ago(20 * HOUR) } }, engagementFixed: 55, lastActivityFixed: ago(20 * HOUR) }),
  lead('lead-aditya', 'Aditya Singh', 'Neha', 90 * DAY, { university: "King's College London", course: 'LLM', city: 'London', intake: 'Sep 2027', source: 'Instagram Click-to-WhatsApp ad', stage: 'visa_granted', budget: 260, room: 'Studio', engagementFixed: 8, lastActivityFixed: ago(8 * DAY) }),
  lead('lead-rohan', 'Rohan Verma', 'Rahul', 30 * DAY, { university: 'University of Leeds', course: 'MSc Engineering', city: 'Leeds', intake: 'Sep 2027', source: 'Website enquiry form', stage: 'offer_accepted', budget: 135, room: 'Shared flat', blockers: { budget: { status: 'open', since: ago(2 * DAY), updated: ago(2 * DAY) } }, engagementFixed: 45, lastActivityFixed: ago(28 * HOUR) }),
  lead('lead-ananya', 'Ananya Gupta', 'Neha', 12 * DAY, { university: "King's College London", course: 'MSc Psychology', city: 'London', intake: 'Sep 2027', source: 'Counsellor referral', stage: 'offer', budget: 250, room: 'Studio', engagementFixed: 35, lastActivityFixed: ago(30 * HOUR) }),
  lead('lead-priya', 'Priya Menon', 'Rahul', 6 * DAY, { university: 'UCL', course: 'MSc Economics', city: 'London', intake: 'Sep 2027', source: 'Website enquiry form', stage: 'applied', budget: 280, room: 'Studio', engagementFixed: 25, lastActivityFixed: ago(3 * DAY) }),
  lead('lead-ishaan', 'Ishaan Kapoor', 'Neha', 3 * DAY, { university: 'University of Warwick', course: 'MSc Business Analytics', city: 'Coventry', intake: 'Sep 2027', source: 'Instagram Click-to-WhatsApp ad', stage: 'exploring', engagementFixed: 15, lastActivityFixed: ago(2 * DAY) }),
  lead('lead-meera', 'Meera Nair', 'Rahul', 20 * DAY, { university: 'Aberystwyth University', course: 'MSc Environmental Science', city: 'Aberystwyth', intake: 'Sep 2027', source: 'Website enquiry form', stage: 'offer', budget: 130, room: 'Shared flat', engagementFixed: 30, lastActivityFixed: ago(4 * DAY) }),
  lead('lead-tanvi', 'Tanvi Joshi', 'Neha', 45 * DAY, { university: 'University of Edinburgh', course: 'MSc Data Science', city: 'Edinburgh', intake: 'Sep 2027', source: 'Counsellor referral', stage: 'offer', budget: 210, room: 'Studio', optedOut: true, engagementFixed: 0, lastActivityFixed: ago(15 * DAY) }),
  lead('lead-nikhil', 'Nikhil Bansal', 'Rahul', 120 * DAY, { university: 'University of Leeds', course: 'MSc Finance', city: 'Leeds', intake: 'Sep 2027', source: 'Website enquiry form', stage: 'offer', budget: 160, room: 'Studio', engagementFixed: 0, lastActivityFixed: ago(40 * DAY) }),
];
