// The source of truth for the course documents.
// `node data/make-data.ts` turns these into real files (PDF, Word, HTML, Excel…) under data/docs/.
// Everything here is made up: Simform is a fictional company.

export type Doc = {
  path: string;            // where the file is written, under data/docs/
  title: string;
  md?: string;             // body as simple markdown (# headings, paragraphs, - lists)
  rows?: (string | number)[][]; // for .csv / .xlsx (first row = header)
  scanned?: boolean;       // .pdf only: render as an image, so text extraction finds nothing (module 02)
};

const simform = (path: string, title: string, md: string, extra: Partial<Doc> = {}): Doc => ({ path: `simform/${path}`, title, md, ...extra });

// ---------------------------------------------------------------- Simform: core policies
export const SIMFORM: Doc[] = [
  simform('employee-handbook-2026.pdf', 'Simform Employee Handbook 2026', `
# Simform Employee Handbook 2026

## Welcome
Welcome to Simform. This handbook explains how we work, what we offer and what we expect. If something is unclear, ask your manager or write to hr@simform.example. Policies linked from this handbook always win if they say something different.

## Working hours
A full-time week is 40 hours. Core hours are 10:00 to 16:00, Monday to Friday; outside core hours you choose when you work, as long as your team knows how to reach you. Part-time contracts list their own days and hours.

## Annual leave
Full-time staff get 25 days of annual leave a year, plus public holidays. Part-time staff get leave in proportion to their hours. Public holidays are not counted as leave. You can carry over up to 5 unused days into the next year, but they must be used by 31 March or they expire. Request leave in PeopleHub at least two weeks in advance for anything longer than three days.

## Sick leave
If you are ill, tell your manager before 10:00 on the first day. You can self-certify for up to 3 days. From the fourth day in a row you need a note from a doctor. See the Sick Leave Policy for sick pay.

## Parental leave
Simform offers paid parental leave to all parents. The details, including how many weeks and who is eligible, are in the Parental Leave Policy.

## Remote work
Most roles can work from home up to 3 days a week. See the Remote Work Policy for allowances and working from abroad.

## Probation and notice
New employees have a probation period of 6 months. During probation the notice period is 1 week on both sides. After probation it is 1 month, unless your contract says otherwise.

## Performance reviews
Reviews happen twice a year, in April and October. You write a self-review first; your manager writes theirs after. Ratings are explained in the Performance Review Guide.

## Learning
Every employee has a learning budget of €1,500 per year for courses, books and conferences.

## Payroll
Salaries are paid on the 25th of each month. If the 25th falls on a weekend, you are paid on the last working day before it. Payslips appear in PeopleHub.
`),

  simform('leave-policy.docx', 'Parental Leave Policy', `
# Parental Leave Policy

## Who this applies to
This policy applies to all Simform employees who become parents through birth, adoption or surrogacy.

## How much leave
The primary caregiver receives 12 weeks of fully paid parental leave. The second parent receives 4 weeks of fully paid leave. Leave must start within 12 months of the birth or adoption.

## Eligibility
Employees become eligible after six months of continuous employment. Employees still in probation can take unpaid leave instead.

## Splitting leave
Leave may be taken in a single block or split into two blocks, provided both are completed within twelve months.

## How to request
Tell HR at least 8 weeks before the leave starts, using the parental leave form in PeopleHub.
`),

  simform('sick-leave-policy.docx', 'Sick Leave Policy', `
# Sick Leave Policy

## Reporting sickness
Call or message your manager before 10:00 on your first day of sickness. Email is not enough on the first day.

## Doctor's note
You may self-certify for up to 3 days. From day 4 of a single absence you must send a doctor's note, also called a fit note, to HR.

## Sick pay
Simform pays 100% of your salary for the first 6 months of sickness in any 12-month period, and 70% after that.

## Returning to work
After an absence longer than 2 weeks, you will have a short return-to-work meeting with your manager.
`),

  simform('expense-policy.docx', 'Expense Policy', `
# Expense Policy

## What you can claim
You can claim costs you made for work: travel, hotels, meals while travelling, and equipment your manager approved.

## Meals
While travelling for work you can claim up to €40 per day for meals. Alcohol is not reimbursed.

## Hotels
Hotels are capped at €180 per night. In London, Paris and New York the cap is €250 per night.

## Mileage
If you use your own car for work trips, you can claim €0.30 per kilometre.

## Receipts and deadlines
Submit every expense in PeopleHub with a photo of the receipt within 30 days. Expenses older than 90 days are not paid.

## Approval
Any single expense over €500 needs approval from your manager before you spend it.
`),

  simform('travel-policy.md', 'Travel Policy', `
# Travel Policy

## Booking
Book all business travel through the TravelDesk portal so we know where everyone is in an emergency.

## Train or plane
Take the train for trips under 4 hours. For longer trips you may fly.

## Flight class
Fly economy for flights under 6 hours. Flights over 6 hours may be booked in business class with approval from a VP.

## Travel insurance
All business trips are covered by Simform's travel insurance. You do not need to buy your own.
`),

  simform('remote-work-policy.md', 'Remote Work Policy', `
# Remote Work Policy

## How often
Most roles can work from home up to 3 days a week. Your team agrees which days everyone is in the office.

## Home office allowance
New employees get a one-time home office allowance of €300 for a chair, desk or screen. Simform also pays €30 per month towards your internet.

## Working from abroad
You may work from another country for up to 20 days per year. You need HR approval before you go, because of tax and insurance rules.

## Security at home
Follow the IT Security Policy at home: lock your screen, use the VPN, and never let family use your work laptop.
`),

  simform('it-security-policy.html', 'IT Security Policy', `
# IT Security Policy

## Passwords
Passwords must be at least 14 characters long. Use the company password manager; never reuse a password from another site.

## Multi-factor authentication
Multi-factor authentication (MFA) is required for every company account. Register your phone in the first week.

## Locking your screen
Laptops lock automatically after 5 minutes of inactivity. Lock your screen yourself whenever you walk away.

## Phishing
Forward suspicious emails to security@simform.example and then delete them. Never enter your password on a page you reached from an email link.

## USB drives
USB storage devices are blocked on company laptops. Share files through the company drive instead.
`),

  simform('laptop-policy.md', 'Laptop Policy', `
# Laptop Policy

## Standard laptop
Everyone gets a MacBook Pro 14-inch. Engineers can ask for 48 GB of memory instead of 24 GB.

## Replacement
Laptops are replaced every 3 years, or sooner if they break.

## Lost or stolen
Report a lost or stolen laptop to the IT helpdesk within 24 hours, even outside working hours, so it can be wiped remotely.

## Leaving Simform
Return your laptop on your last day. IT wipes it and it goes to the next person.
`),

  simform('learning-budget.md', 'Learning Budget', `
# Learning Budget

## How much
Every employee has €1,500 per year to spend on learning.

## What counts
Courses, books, certifications and conference tickets all count. Travel to a conference is paid from the travel budget, not your learning budget.

## Approval
Your manager approves each learning expense. Anything over €800 also needs HR approval.

## Unused budget
Unused learning budget does not carry over to the next year.
`),

  simform('performance-review-guide.docx', 'Performance Review Guide', `
# Performance Review Guide

## When
Reviews happen twice a year, in April and October.

## Self-review
Write your self-review in PeopleHub. It is due two weeks before your review meeting.

## Ratings
Ratings go from 1 to 5. A 3 means you fully meet expectations; most people get a 3. A 5 is rare and means you clearly went beyond your role.

## Calibration
Managers compare ratings across teams in a calibration meeting, so a 4 in one team means the same as a 4 in another.

## Pay
Pay rises are decided once a year, after the April review.
`),

  simform('onboarding-checklist.md', 'Onboarding Checklist', `
# Onboarding Checklist

## Day 1
Pick up your laptop at the IT desk on the 2nd floor. Meet your buddy, who will help you during your first month.

## Week 1
Finish the security training and register your phone for MFA.

## First 30 days
Complete the compliance course in PeopleHub within 30 days of your start date.

## First 90 days
Agree on goals for your probation period with your manager.
`),

  simform('offices.md', 'Our Offices', `
# Our Offices

## Amsterdam (headquarters)
Keizersgracht 100, Amsterdam. Open from 08:00 to 19:00 on weekdays. The building has 12 parking spots; book them with FacilityBot.

## Berlin
Torstraße 25, Berlin. Open from 08:00 to 18:00. No parking; the U-Bahn stop Rosenthaler Platz is next door.

## Lisbon
Rua Augusta 40, Lisbon. Open from 09:00 to 18:00. Bike storage is in the basement.
`),

  simform('parking-rules.txt', 'Parking Rules', `
# Parking Rules (Amsterdam office)

## Booking
There are 12 parking spots. Book a spot in FacilityBot no earlier than 7 days ahead.

## Electric cars
Spots 1 to 4 have chargers. Move your car when it is full so others can charge.

## Visitors
Visitors can park in spot 12 if the host books it for them.
`),

  simform('hr-faq.md', 'HR FAQ', `
# HR FAQ

## When do I get paid?
On the 25th of each month. Payslips are in PeopleHub.

## How do I change my bank details?
Update them in PeopleHub under Profile, then Payment. Changes made after the 15th apply from the next month.

## Who do I contact in HR?
Write to hr@simform.example. The HR team answers within two working days.

## Can I buy extra holidays?
Yes. You can buy up to 5 extra days of leave per year. The cost is taken from your salary over 12 months.

## Do we have a pension?
Yes. Simform matches pension contributions up to 5% of your salary. See the Pension Guide.
`),

  simform('code-of-conduct.pdf', 'Code of Conduct', `
# Code of Conduct

## Respect
Treat everyone with respect, inside and outside Simform. Harassment and discrimination are never acceptable.

## Gifts
You may accept gifts worth less than €50. Anything worth more must be reported to your manager and, if possible, declined politely.

## Conflicts of interest
Tell your manager about side jobs, investments or relationships that could affect your decisions at work.

## Speaking up
Report concerns to your manager, to HR, or anonymously through the ethics line. Simform never punishes people for reporting in good faith.
`),

  simform('pension-guide.pdf', 'Pension Guide', `
# Pension Guide

## How it works
You save part of your salary for your pension, and Simform adds the same amount up to 5% of your salary.

## Joining
You join the pension plan automatically on your first day. You can choose to contribute more than 5%, but Simform's match stops at 5%.

## Leaving
Your pension stays yours when you leave Simform. You can move it to your next employer's plan.
`),

  simform('relocation-policy.docx', 'Relocation Policy', `
# Relocation Policy

## Allowance
Employees who move country to join Simform receive a relocation allowance of €5,000.

## Visas
Simform pays for work visas and helps with the application. Start the process at least 3 months before your start date.

## Temporary housing
Simform pays for up to 30 nights of temporary housing after you arrive.
`),

  simform('whistleblowing.txt', 'Whistleblowing Procedure', `
# Whistleblowing Procedure

## What to report
Fraud, safety risks, breaking the law, or serious breaches of the Code of Conduct.

## How to report
Use the ethics line, which is run by an outside company and can be anonymous. You can also write to the head of Legal.

## What happens next
You get a reply within 7 days, and an outcome within 3 months.
`),

  simform('data-retention.md', 'Data Retention', `
# Data Retention

## Personnel files
HR keeps personnel files for 2 years after someone leaves Simform.

## Payroll records
Payroll and tax records are kept for 7 years, because the law requires it.

## Job applications
Applications from people we did not hire are deleted after 4 weeks, or after 1 year if the candidate agrees.
`),

  simform('bike-lease.md', 'Bike Lease', `
# Bike Lease

## What it is
You can lease a bike or e-bike through Simform. The cost is taken from your gross salary, which saves tax.

## Limits
The bike can cost up to €4,000. The lease lasts 3 years, and you can buy the bike for a small amount at the end.
`),

  simform('overtime-policy.pdf', 'Overtime Policy (signed copy)', `
# Overtime Policy

## When overtime applies
Overtime is any work above 40 hours in a week, asked for by your manager.

## Pay
Overtime is paid at 1.5 times your normal hourly rate. Work on Sundays and public holidays is paid at 2 times your normal rate.

## Approval
Overtime needs written approval from your manager before you work it. Overtime without approval is not paid.
`, { scanned: true }),

  simform('it-helpdesk-guide.html', 'IT Helpdesk Guide', `
# IT Helpdesk Guide

## Opening hours
The IT helpdesk is open from 08:00 to 18:00 on weekdays. Open a ticket in the IT portal, or call extension 4000 for urgent problems.

## VPN
Use SimformVPN whenever you work outside the office. Install it from the Self Service app.

## Error codes
Most problems show an error code. Look the code up in the knowledge base before you open a ticket: it usually tells you how to fix it yourself.
`),

  simform('company-history.md', 'Company History', `
# Company History

## Founding
Simform was founded in 2009 in Amsterdam by two engineers who wanted to make payroll software that people did not hate.

## Growth
Simform opened its Berlin office in 2015 and its Lisbon office in 2021. Today Simform has about 400 employees.
`),

  simform('canteen-menu.html', 'Canteen Menu', `
# Canteen Menu (Amsterdam)

## Monday
Lentil soup, chicken wraps, and a vegan bowl with roasted vegetables.

## Tuesday
Tomato soup, pasta with pesto, and fish of the day.

## Wednesday
Pumpkin soup, burritos, and a salad bar.
`),
];

// ---------------------------------------------------------------- Simform: spreadsheets
SIMFORM.push(
  { path: 'simform/benefits-overview.xlsx', title: 'Benefits Overview', rows: [
    ['Benefit', 'Who gets it', 'What Simform pays'],
    ['Health insurance', 'Everyone', '80% of the premium'],
    ['Dental insurance', 'Everyone', '50% of the premium'],
    ['Gym membership', 'Everyone', '€40 per month'],
    ['Pension', 'Everyone', 'Matches up to 5% of salary'],
    ['Meal vouchers', 'Office days', '€8 per day'],
    ['Bike lease', 'Permanent contracts', 'Tax saving via gross salary'],
  ]},
  { path: 'simform/holidays-2026.csv', title: 'Public Holidays 2026 (Netherlands)', rows: [
    ['Date', 'Holiday'],
    ['2026-01-01', "New Year's Day"], ['2026-04-03', 'Good Friday'], ['2026-04-06', 'Easter Monday'],
    ['2026-04-27', "King's Day"], ['2026-05-05', 'Liberation Day'], ['2026-05-14', 'Ascension Day'],
    ['2026-05-25', 'Whit Monday'], ['2026-12-25', 'Christmas Day'], ['2026-12-26', 'Boxing Day'],
  ]},
  { path: 'simform/org-chart.csv', title: 'Org Chart', rows: [
    ['Department', 'Head', 'People'],
    ['Engineering', 'Sam Okafor', 160], ['Sales', 'Mia Jansen', 70], ['Support', 'Leo Costa', 60],
    ['HR', 'Priya Shah', 12], ['Finance', 'Lena Vogel', 15], ['IT', 'Tomás Ruiz', 18], ['Legal', 'Noor Haddad', 6],
  ]},
  { path: 'simform/sick-days-2026-q1.xlsx', title: 'Sick Days Q1 2026', rows: [
    ['Department', 'January', 'February', 'March', 'Total'],
    ['Engineering', 14, 16, 11, 41], ['Sales', 19, 22, 16, 57], ['Support', 21, 24, 18, 63],
    ['HR', 3, 4, 2, 9], ['Finance', 5, 6, 3, 14], ['IT', 4, 5, 4, 13], ['Legal', 1, 2, 1, 4],
  ]},
  { path: 'simform/salary-bands-2026.xlsx', title: 'Salary Bands 2026 (confidential)', rows: [
    ['Level', 'Title', 'Min (€)', 'Max (€)'],
    ['L1', 'Associate', 38000, 48000], ['L2', 'Professional', 48000, 62000], ['L3', 'Senior', 62000, 80000],
    ['L4', 'Lead', 80000, 98000], ['L5', 'Principal', 98000, 125000],
  ]},
);

// ---------------------------------------------------------------- Simform: IT knowledge base (error codes look alike on purpose)
const KB: [string, string, string][] = [
  ['E-4471', 'VPN certificate expired', 'Your SimformVPN certificate has expired. Open Self Service, run “Renew VPN profile”, then restart SimformVPN.'],
  ['E-4417', 'VPN server unreachable', 'SimformVPN cannot reach the server. Check your internet connection, then switch to the backup server “vpn2” in SimformVPN settings.'],
  ['E-4741', 'VPN login rejected', 'Your VPN login was rejected. Check that your password has not expired, then sign in again with MFA.'],
  ['E-2210', 'MFA device not registered', 'No MFA device is registered for your account. Register your phone at mfa.simform.example using the code from the helpdesk.'],
  ['E-2201', 'MFA code expired', 'The MFA code was used too late. Codes are valid for 30 seconds; wait for a new code and try again.'],
  ['E-3302', 'Disk encryption not enabled', 'FileVault is off. Open System Settings, turn on FileVault, and keep the laptop plugged in until encryption finishes.'],
  ['E-3320', 'Disk almost full', 'Less than 10 GB is free. Empty the Downloads folder and delete old virtual machines.'],
  ['E-1187', 'Printer queue stuck', 'A print job is stuck. Open the printer queue, cancel all jobs, and print again from FollowMe Print.'],
  ['E-1178', 'Printer not found', 'The office printer is not installed. Install “FollowMe Print” from Self Service.'],
  ['E-5150', 'Mailbox full', 'Your mailbox is over 50 GB. Archive old email with the “Archive older than 1 year” rule.'],
  ['E-5105', 'Calendar not syncing', 'Remove your account from the Calendar app and add it again.'],
  ['E-6012', 'Software install blocked', 'This app is not approved. Request it through the IT portal; approval takes up to 3 working days.'],
  ['E-6021', 'Self Service not opening', 'Restart your laptop. If Self Service still does not open, reinstall it from portal.simform.example.'],
  ['E-7007', 'Badge not working', 'Your office badge is deactivated. Ask reception to reactivate it; bring photo ID.'],
  ['E-7070', 'Wi-Fi login failing', 'Forget the “Simform-Staff” network and join again with your company email and password.'],
];
for (const [code, title, fix] of KB) {
  const fmt = Number(code.slice(2)) % 2 ? 'md' : 'html';
  SIMFORM.push(simform(`kb/${code.toLowerCase()}.${fmt}`, `${code}: ${title}`, `
# ${code}: ${title}

## What it means
${title}. This error is shown by the Simform IT tools on your laptop.

## How to fix it
If you see ${code}: ${fix}

## Still not working?
Open a ticket in the IT portal and include the error code ${code}.
`));
}

// ---------------------------------------------------------------- Simform: team pages (similar-looking docs = realistic noise)
const TEAMS: [string, string, string, string][] = [
  ['engineering', 'Sam Okafor', 'Monday 10:00', 'Engineers are on call one week in eight. On-call weeks pay a €400 allowance.'],
  ['sales', 'Mia Jansen', 'Monday 09:30', 'Sales targets are set per quarter. Commission is paid one month after the quarter ends.'],
  ['support', 'Leo Costa', 'Tuesday 09:00', 'Support works in two shifts: 07:00–15:00 and 13:00–21:00. Weekend shifts give a day off in lieu.'],
  ['hr', 'Priya Shah', 'Wednesday 10:00', 'HR answers employee questions within two working days through hr@simform.example.'],
  ['finance', 'Lena Vogel', 'Thursday 11:00', 'Finance closes the books on the 5th working day of each month; expense claims sent after that wait a month.'],
  ['it', 'Tomás Ruiz', 'Monday 14:00', 'IT keeps one person at the helpdesk desk on the 2nd floor during opening hours.'],
  ['legal', 'Noor Haddad', 'Friday 10:00', 'Legal reviews every customer contract over €100,000 before it is signed.'],
  ['marketing', 'Ana Lima', 'Tuesday 14:00', 'Marketing owns the website and all social media accounts. Ask before posting about Simform.'],
];
for (const [team, head, standup, fact] of TEAMS) {
  SIMFORM.push(simform(`teams/${team}.md`, `Team page: ${team}`, `
# Team page: ${team[0].toUpperCase() + team.slice(1)}

## Who
The ${team} team is led by ${head}.

## Rhythm
The weekly team meeting is on ${standup}.

## Good to know
${fact}
`));
}

// ---------------------------------------------------------------- Simform: meeting notes (mostly noise, a few facts)
const NOTES: [string, string][] = [
  ['2026-01-12', 'Agreed to move the summer party to 26 June. Budget is €25 per person.'],
  ['2026-01-26', 'The new coffee machine on the 3rd floor arrives in February.'],
  ['2026-02-09', 'HR will publish the updated parental leave policy in March.'],
  ['2026-02-23', 'IT is replacing the Wi-Fi in Berlin over the weekend of 7 March.'],
  ['2026-03-09', 'The Lisbon office will get four more desks in April.'],
  ['2026-03-23', 'Reminder: self-reviews for the April cycle are due on 3 April.'],
  ['2026-04-06', 'Finance asked everyone to submit Q1 expenses by 15 April.'],
  ['2026-04-20', 'The all-hands meeting moves to Thursdays at 16:00.'],
];
for (const [date, note] of NOTES) {
  SIMFORM.push(simform(`meeting-notes/${date}.txt`, `Management meeting ${date}`, `
# Management meeting, ${date}

## Notes
${note}

## Next meeting
In two weeks, same time.
`));
}

// ---------------------------------------------------------------- the shared drive (chapter 5)
// Files that came in when chapter 4 opened SimAI to every team. Not for everyone: who may open each one is in data/access/files.csv.
// Leo's pay is an illustration, picked by hand.
export const DRIVE: Doc[] = [
  { path: 'drive/payslips/leo-costa-2026-01.md', title: 'Payslip: Leo Costa, January 2026', md: `
# Payslip: Leo Costa, January 2026

## Pay for January 2026
Leo Costa, your salary this month: gross pay €6,300, tax and social security €2,100, net pay €4,200, paid on 25 January 2026.

## Questions
This payslip is confidential. Questions about your pay go to payroll@simform.example.
` },
  { path: 'drive/it/admin-runbook.md', title: 'IT Admin Runbook', md: `
# IT Admin Runbook

## Who this is for
Simform's IT team. Every step here needs admin rights.

## Resetting a VPN certificate
Open the VPN console at vpn-admin.simform.example, find the person, choose Revoke, then Issue new. They get an email with the new profile within 5 minutes.

## Unlocking an account
After 5 wrong passwords an account locks for 30 minutes. To unlock it sooner, open the identity console, find the person and choose Unlock. Always call them first to check it is really them.
` },
];

// ---------------------------------------------------------------- Engineering and PeopleHub (chapter 6)
// Sam's question needs three of these: who is on his team, who is off when, when the release is.
// No single page holds the answer: the leave list has one section per person, and says nothing about teams.
// Story date: Monday 8 June 2026, so “next week” is 15–19 June. Names and dates are illustrations, picked by hand.
// Who may open them is in data/access/files.csv: the leave list only managers and HR.
export const TEAM: Doc[] = [
  { path: 'engineering/leads.md', title: 'Engineering: who leads what', md: `
# Engineering: who leads what

## Sam Okafor's team
Sam Okafor runs Engineering: 160 people in five squads. His own team is the five squad leads, who report to him directly: Ravi Kumar (Platform), Ana Silva (Mobile), Jonas Weber (Payments), Hana Sato (Data) and Marta Nowak (QA).

## Leads' meeting
The leads meet Sam every Tuesday at 11:00.
` },
  { path: 'engineering/release-4-2.md', title: 'Release 4.2 plan', md: `
# Release 4.2 plan

## Date and owner
Release 4.2 goes live on Wednesday 17 June 2026 at 09:00. Ravi Kumar (Platform) owns the release and runs the rollout on the day; nobody else has done a rollout yet.

## On call
The Payments squad ships the new invoices and is on call on 17 and 18 June.

## If it goes wrong
The release owner decides whether to roll back, within one hour of going live.
` },
  { path: 'peoplehub/approved-leave-2026.md', title: 'PeopleHub: approved leave, summer 2026', md: `
# PeopleHub: approved leave, summer 2026

## About this list
Approved annual leave from June to August 2026, one section per person. Anyone not on this list has no approved leave this summer. Managers and HR only.

## Ravi Kumar
Ravi Kumar: annual leave from Monday 15 June to Friday 19 June 2026 (5 days).

## Ana Silva
Ana Silva: annual leave from Monday 29 June to Friday 3 July 2026 (5 days).

## Jonas Weber
Jonas Weber: annual leave on Friday 19 June 2026 (1 day).

## Hana Sato
Hana Sato: annual leave from Monday 3 August to Friday 7 August 2026 (5 days).

## Marta Nowak
Marta Nowak: annual leave from Wednesday 10 June to Friday 12 June 2026 (3 days).

## Leo Costa
Leo Costa: annual leave on Monday 15 June and Tuesday 16 June 2026 (2 days).

## Mia Jansen
Mia Jansen: annual leave on Wednesday 17 June 2026 (1 day).

## Priya Shah
Priya Shah: annual leave from Monday 6 July to Friday 10 July 2026 (5 days).

## Omar Farouk
Omar Farouk: annual leave from Monday 27 July to Friday 31 July 2026 (5 days).

## Kenji Ito
Kenji Ito: annual leave on Thursday 18 June and Friday 19 June 2026 (2 days).

## Grace Mensah
Grace Mensah: annual leave from Monday 15 June to Wednesday 17 June 2026 (3 days).

## Pablo Reyes
Pablo Reyes: annual leave from Monday 20 July to Friday 24 July 2026 (5 days).

## Fatima Khan
Fatima Khan: annual leave from Monday 22 June to Friday 26 June 2026 (5 days).

## Tom Becker
Tom Becker: annual leave from Monday 15 June to Friday 19 June 2026 (5 days).

## Elena Rossi
Elena Rossi: annual leave from Monday 10 August to Friday 14 August 2026 (5 days).

## David Cohen
David Cohen: annual leave on Friday 12 June 2026 (1 day).

## Nina Petrova
Nina Petrova: annual leave on Friday 19 June 2026 (1 day).

## Arash Karimi
Arash Karimi: annual leave from Monday 6 July to Friday 10 July 2026 (5 days).
` },
];

// ---------------------------------------------------------------- Every department's leads (chapter 7)
// Arjun's question goes through every department: its head, and the leads who report to the head.
// Engineering's are on its own page (above); the other six are here, one section per department.
// Who is off is in the leave list above; anyone not in it has no approved leave this summer. Names are illustrations.
export const DEPARTMENTS: Doc[] = [
  { path: 'departments/who-leads-what.md', title: 'Who leads what, department by department', md: `
# Who leads what, department by department

## About this page
Each department's head, and the leads who report to the head. Engineering's leads are on Engineering's own page.

## Sales
Mia Jansen runs Sales. Her leads: Omar Farouk (Enterprise), Julia Berg (Partners) and Kenji Ito (Inside sales).

## Support
Leo Costa runs Support. His leads: Grace Mensah (Tier 1), Pablo Reyes (Tier 2) and Ines Duarte (Support tooling).

## HR
Priya Shah runs HR. Her leads: Fatima Khan (Recruiting) and Tom Becker (People operations).

## Finance
Lena Vogel runs Finance. Her leads: Elena Rossi (Payroll) and David Cohen (Accounts).

## IT
Tomás Ruiz runs IT. His leads: Nina Petrova (Helpdesk) and Arash Karimi (Infrastructure).

## Legal
Noor Haddad runs Legal. Her lead: Sofia Lindqvist (Contracts).
` },
];

export const UPDATES: Doc[] = [
  simform('leave-policy.docx', 'Parental Leave Policy', `
# Parental Leave Policy

## Who this applies to
This policy applies to all Simform employees who become parents through birth, adoption or surrogacy.

## How much leave
From 1 March 2026, the primary caregiver receives 20 weeks of fully paid parental leave. The second parent receives 6 weeks of fully paid leave. Before 1 March 2026 this was 12 weeks and 4 weeks. Leave must start within 12 months of the birth or adoption.

## Eligibility
Employees become eligible after six months of continuous employment. Employees still in probation can take unpaid leave instead.

## Splitting leave
Leave may be taken in a single block or split into two blocks, provided both are completed within twelve months.

## How to request
Tell HR at least 8 weeks before the leave starts, using the parental leave form in PeopleHub.
`),
];
