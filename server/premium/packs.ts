/**
 * Premium template packs. SERVER ONLY: this file is imported by functions/,
 * never by src/, so the templates are not in the public bundle and are only
 * delivered to holders of a valid license (see server/handlers.ts → pack).
 */
import { contact, t, type Template } from "../../src/lib/forms/templateBuilder";

const smallBusiness: Template[] = [
  t("po", "Purchase Order", "business", "Order goods or services from a supplier, with line items and approval.", (b) =>
    b.section("Buyer").pair(["Company"], ["PO number"]).pair(["Order date", "date"], ["Required by", "date"]).field("Ship to")
      .section("Supplier").pair(["Supplier"], ["Contact"]).pair(["Phone", "phone"], ["Email", "email"])
      .section("Items").table(["Item / description", "Qty", "Unit price", "Total"], 8, "Line")
      .pair(["Subtotal"], ["Shipping"]).pair(["Tax"], ["Order total"])
      .dropdown("Payment terms", ["Due on receipt", "Net 15", "Net 30", "Net 60"])
      .field("Notes", "text", { multiline: true, height: 40 })
      .signature("Authorized by")),
  t("quote", "Quote / Estimate", "business", "Send a professional price quote with validity date and acceptance.", (b) =>
    b.section("From").pair(["Business"], ["Quote number"]).pair(["Date", "date"], ["Valid until", "date"])
      .section("Prepared for").field("Client name").field("Client address")
      .section("Scope").field("Project description", "text", { multiline: true, height: 50 })
      .table(["Service / item", "Qty", "Rate", "Amount"], 6, "Item")
      .pair(["Subtotal"], ["Discount"]).pair(["Tax"], ["Total"])
      .paragraph("To accept this quote, sign below and return it before the expiry date.")
      .signature("Client acceptance")),
  t("work-order", "Work Order", "business", "Assign a job with location, tasks, materials, hours and sign-off.", (b) =>
    b.section("Job").pair(["Work order #"], ["Date", "date"]).pair(["Customer"], ["Phone", "phone"]).field("Job location")
      .radios("Priority", ["Low", "Normal", "High", "Emergency"])
      .field("Work requested", "text", { multiline: true, height: 50 })
      .section("Labor").table(["Technician", "Date", "Hours", "Rate"], 4, "Labor")
      .section("Materials").table(["Material", "Qty", "Cost"], 4, "Material")
      .checkboxes(["Work completed", "Follow-up needed", "Customer notified"], 3)
      .signature("Customer sign-off")),
  t("expense-report", "Expense Report", "business", "Claim business expenses with categories, totals and approval.", (b) =>
    b.section("Employee").pair(["Name"], ["Department"]).pair(["Period from", "date"], ["Period to", "date"])
      .section("Expenses").table(["Date", "Description", "Category", "Amount"], 10, "Expense")
      .pair(["Total claimed"], ["Advance received"]).field("Amount due")
      .checkboxes(["Receipts attached"], 1)
      .signature("Employee signature").signature("Approved by")),
  t("timesheet", "Weekly Timesheet", "business", "Track daily hours, breaks and overtime for one week.", (b) =>
    b.section("Employee").pair(["Name"], ["Employee ID"]).pair(["Week starting", "date"], ["Manager"])
      .section("Hours").table(["Day", "Start", "End", "Break", "Total"], 7, "Day")
      .pair(["Regular hours"], ["Overtime hours"])
      .signature("Employee signature").signature("Supervisor signature")),
  t("incident-report", "Incident Report", "business", "Record what happened, who was involved and what was done.", (b) =>
    b.section("Incident").pair(["Date", "date"], ["Time"]).field("Location")
      .dropdown("Type", ["Injury", "Near miss", "Property damage", "Security", "Other"])
      .field("What happened?", "text", { multiline: true, height: 70 })
      .section("People involved").table(["Name", "Role", "Phone"], 3, "Person")
      .section("Response").field("Actions taken", "text", { multiline: true, height: 50 })
      .radios("First aid given?", ["Yes", "No"]).radios("Reported to authorities?", ["Yes", "No"])
      .signature("Reported by")),
  t("vendor-application", "Vendor Application", "business", "Collect supplier details, references and banking preferences.", (b) =>
    contact(b.section("Vendor")).field("Business name").pair(["Tax ID"], ["Years in business"])
      .section("Products and services").field("Describe what you supply", "text", { multiline: true, height: 50 })
      .checkboxes(["Insured", "Licensed", "Minority-owned", "Woman-owned", "Veteran-owned", "Local business"], 3, "Vendor")
      .section("References").table(["Company", "Contact", "Phone"], 3, "Reference")
      .radios("Preferred payment", ["Bank transfer", "Check", "Card"])
      .signature("Authorized signature")),
  t("client-onboarding", "Client Onboarding Checklist", "business", "Make sure every new client is set up the same way.", (b) =>
    b.section("Client").pair(["Client"], ["Start date", "date"]).pair(["Account manager"], ["Contract value"])
      .section("Before kickoff").checkboxes(["Contract signed", "Deposit received", "Welcome email sent", "Accounts created", "Kickoff scheduled", "Brief received"], 2, "Pre")
      .section("First 30 days").checkboxes(["Kickoff meeting held", "Goals agreed", "Reporting set up", "First deliverable", "Feedback call"], 2, "Day30")
      .field("Notes", "text", { multiline: true, height: 60 })),
];

const landlord: Template[] = [
  t("rental-application", "Rental Application", "housing", "Screen applicants: personal details, rental history, income, references and consent.", (b) =>
    contact(b.section("Applicant")).pair(["Date of birth", "date"], ["Driver's license #"])
      .section("Property").pair(["Property address"], ["Desired move-in", "date"]).pair(["Monthly rent"], ["Lease term"])
      .section("Rental history").table(["Address", "Landlord", "Phone", "From - to"], 3, "Residence")
      .radios("Ever been evicted?", ["Yes", "No"])
      .section("Employment and income").pair(["Employer"], ["Position"]).pair(["Monthly income"], ["Years employed"])
      .section("Occupants").table(["Name", "Age", "Relationship"], 4, "Occupant")
      .radios("Pets?", ["None", "Cat", "Dog", "Other"]).radios("Smoker?", ["Yes", "No"])
      .section("References").table(["Name", "Relationship", "Phone"], 2, "Reference")
      .paragraph("I certify the information above is true and authorize the landlord to verify it, including credit and background checks.")
      .signature("Applicant signature")),
  t("move-in-out-inspection", "Move-In / Move-Out Inspection", "housing", "Room-by-room condition report signed at move-in and again at move-out.", (b) =>
    b.section("Property").pair(["Tenant"], ["Unit"]).field("Address").pair(["Move-in date", "date"], ["Move-out date", "date"])
      .section("Condition (Good / Fair / Damaged + notes)")
      .table(["Room / item", "Move-in condition", "Move-out condition", "Notes"], 14, "Room")
      .pair(["Keys issued"], ["Keys returned"]).pair(["Meter reading in"], ["Meter reading out"])
      .signature("Tenant (move-in)").signature("Landlord (move-in)").signature("Tenant (move-out)").signature("Landlord (move-out)")),
  t("lease-addendum", "Lease Addendum", "housing", "Add or change terms of an existing lease, signed by all parties.", (b) =>
    b.section("Original lease").pair(["Landlord"], ["Tenant(s)"]).field("Property address").pair(["Lease date", "date"], ["Addendum effective", "date"])
      .section("Changes").field("Terms added or changed", "text", { multiline: true, height: 160 })
      .paragraph("All other terms of the original lease remain in full force. If this addendum conflicts with the lease, this addendum controls.")
      .signature("Landlord signature").signature("Tenant signature").signature("Co-tenant signature")),
  t("tenant-maintenance-log", "Repair Request & Work Log", "housing", "Tenant requests a repair; landlord records permission to enter, work done and cost.", (b) =>
    b.section("Request").pair(["Tenant"], ["Unit"]).pair(["Phone", "phone"], ["Date submitted", "date"])
      .dropdown("Area", ["Plumbing", "Electrical", "Heating / cooling", "Appliance", "Pest", "Locks / doors", "Other"])
      .radios("Urgency", ["Emergency", "Within 48 hours", "When convenient"])
      .field("Describe the problem", "text", { multiline: true, height: 60 })
      .radios("Permission to enter if not home?", ["Yes", "No"])
      .section("Office use").pair(["Assigned to"], ["Date completed", "date"]).field("Work performed", "text", { multiline: true, height: 50 })
      .pair(["Parts cost"], ["Labor cost"]).radios("Charged to tenant?", ["Yes", "No"])
      .signature("Tenant confirms work completed")),
  t("rent-receipt", "Rent Receipt", "housing", "Give tenants a written record of each rent payment.", (b) =>
    b.section("Receipt").pair(["Receipt #"], ["Date", "date"]).pair(["Received from"], ["Unit"]).field("Property address")
      .pair(["Amount paid"], ["Rent period"]).radios("Paid by", ["Cash", "Check", "Bank transfer", "Card", "Money order"])
      .pair(["Check / reference #"], ["Balance due"]).field("Notes")
      .signature("Received by (landlord / agent)")),
  t("notice-to-enter", "Notice of Entry", "housing", "Give tenants advance written notice that you will enter the unit.", (b) =>
    b.section("Notice").pair(["To (tenant)"], ["Unit"]).field("Address").pair(["Date of notice", "date"], ["Entry date", "date"]).pair(["From (time)"], ["To (time)"])
      .section("Reason for entry").checkboxes(["Repairs", "Inspection", "Show to buyers / tenants", "Pest control", "Appraisal", "Other"], 3, "Reason")
      .field("Details", "text", { multiline: true, height: 40 })
      .paragraph("Check your local laws for the minimum notice period required before entry.")
      .signature("Landlord / agent")),
  t("pet-addendum", "Pet Agreement", "housing", "Allow a pet with rules, deposit and tenant responsibility for damage.", (b) =>
    b.section("Pet").pair(["Tenant"], ["Unit"]).pair(["Pet name"], ["Type / breed"]).pair(["Weight"], ["Age"]).radios("Vaccinations current?", ["Yes", "No"])
      .section("Terms").pair(["Pet deposit"], ["Monthly pet rent"])
      .checkboxes(["Pet will be licensed as required", "Waste cleaned up promptly", "No nuisance noise", "Tenant pays for pet damage", "Pet leashed in common areas"], 1, "Term")
      .signature("Tenant signature").signature("Landlord signature")),
  t("security-deposit-return", "Security Deposit Itemization", "housing", "Itemize deductions from a security deposit and the amount refunded.", (b) =>
    b.section("Tenancy").pair(["Former tenant"], ["Unit"]).field("Forwarding address").pair(["Move-out date", "date"], ["Deposit held"])
      .section("Deductions").table(["Item", "Reason", "Amount"], 8, "Deduction")
      .pair(["Total deductions"], ["Refund due"]).pair(["Refund date", "date"], ["Check #"])
      .signature("Landlord signature")),
];

const contractor: Template[] = [
  t("job-estimate", "Job Estimate", "business", "Price a job with labor, materials, timeline and customer approval.", (b) =>
    b.section("Contractor").pair(["Company"], ["License #"]).pair(["Phone", "phone"], ["Estimate #"])
      .section("Customer").pair(["Name"], ["Phone", "phone"]).field("Job address").pair(["Estimate date", "date"], ["Valid for (days)"])
      .section("Scope of work").field("Description", "text", { multiline: true, height: 60 })
      .section("Labor").table(["Task", "Hours", "Rate", "Amount"], 5, "Labor")
      .section("Materials").table(["Material", "Qty", "Unit cost", "Amount"], 6, "Material")
      .pair(["Subtotal"], ["Tax"]).pair(["Total estimate"], ["Deposit required"]).pair(["Start date", "date"], ["Est. completion", "date"])
      .signature("Customer approval")),
  t("change-order", "Change Order", "business", "Document changes to scope, price and schedule before doing extra work.", (b) =>
    b.section("Project").pair(["Change order #"], ["Date", "date"]).pair(["Project"], ["Customer"]).field("Original contract date", "date")
      .section("Change").field("Description of change", "text", { multiline: true, height: 70 }).field("Reason", "text", { multiline: true, height: 40 })
      .section("Cost and schedule").pair(["Original contract"], ["Previous changes"]).pair(["This change"], ["New contract total"])
      .pair(["Days added"], ["New completion", "date"])
      .signature("Contractor").signature("Customer")),
  t("lien-waiver", "Lien Waiver (Conditional)", "business", "Waive lien rights for a payment, conditional on the payment clearing.", (b) =>
    b.section("Details").pair(["Claimant"], ["Customer"]).field("Job / property").pair(["Through date", "date"], ["Payment amount"])
      .paragraph("Upon receipt of the payment above, the claimant waives and releases lien and payment bond rights for labor, services and materials furnished through the date shown. This waiver takes effect only when the payment has cleared. Many states require a specific statutory form; check your state's requirements.")
      .field("Exceptions (unpaid amounts, retention)", "text", { multiline: true, height: 40 })
      .signature("Claimant signature").pair(["Printed name"], ["Title"])),
  t("daily-job-log", "Daily Job Log", "business", "Record crew, weather, work done, deliveries and problems each day.", (b) =>
    b.section("Day").pair(["Project"], ["Date", "date"]).pair(["Supervisor"], ["Weather"])
      .section("Crew on site").table(["Name / trade", "Hours", "Task"], 6, "Crew")
      .field("Work completed", "text", { multiline: true, height: 60 })
      .section("Deliveries and equipment").table(["Item", "Supplier", "Qty"], 3, "Delivery")
      .field("Delays / problems", "text", { multiline: true, height: 40 })
      .checkboxes(["Safety meeting held", "Photos taken", "Site secured"], 3)
      .signature("Supervisor")),
  t("punch-list", "Punch List", "business", "Track the final items to fix before a job is signed off.", (b) =>
    b.section("Project").pair(["Project"], ["Walk-through date", "date"]).pair(["Customer"], ["Contractor"])
      .section("Items").table(["#", "Location", "Item to fix", "Assigned", "Done"], 16, "Item")
      .signature("Customer: all items complete").signature("Contractor")),
  t("safety-checklist", "Job Site Safety Checklist", "business", "Daily site safety walk: PPE, ladders, electrical, housekeeping and fire.", (b) =>
    b.section("Inspection").pair(["Site"], ["Date", "date"]).field("Inspector")
      .section("PPE").checkboxes(["Hard hats worn", "Eye protection", "Hi-vis vests", "Gloves", "Hearing protection", "Fall protection in use"], 2, "PPE")
      .section("Site").checkboxes(["Ladders inspected", "Scaffolds tagged", "Cords and tools OK", "Walkways clear", "Fire extinguisher present", "First aid kit stocked"], 2, "Site")
      .field("Hazards found / action taken", "text", { multiline: true, height: 60 })
      .signature("Inspector")),
  t("subcontractor-agreement", "Subcontractor Agreement", "business", "Short agreement covering scope, price, insurance and payment terms.", (b) =>
    b.section("Parties").pair(["Contractor"], ["Subcontractor"]).pair(["Sub license #"], ["Sub phone", "phone"])
      .section("Work").field("Project / address").field("Scope of work", "text", { multiline: true, height: 60 }).pair(["Start date", "date"], ["Completion date", "date"])
      .section("Payment").pair(["Contract price"], ["Retention %"]).dropdown("Payment terms", ["On completion", "Net 15", "Net 30", "Progress payments"])
      .checkboxes(["Certificate of insurance provided", "Workers' comp coverage", "W-9 received"], 1, "Docs")
      .signature("Contractor").signature("Subcontractor")),
  t("project-completion", "Project Completion Certificate", "business", "Customer confirms the job is finished and accepted.", (b) =>
    b.section("Project").pair(["Project"], ["Customer"]).field("Address").pair(["Completion date", "date"], ["Final amount"])
      .checkboxes(["All work completed as agreed", "Site cleaned", "Warranty information received", "Final walk-through done"], 1, "Check")
      .field("Comments", "text", { multiline: true, height: 50 })
      .signature("Customer").signature("Contractor")),
];

const healthIntake: Template[] = [
  t("patient-intake", "New Patient Intake", "personal", "Demographics, insurance, emergency contact and reason for visit.", (b) =>
    contact(b.section("Patient")).pair(["Date of birth", "date"], ["Sex"]).dropdown("Preferred contact", ["Phone", "Text", "Email"])
      .section("Insurance").pair(["Insurance provider"], ["Member ID"]).pair(["Group #"], ["Policy holder"])
      .section("Emergency contact").pair(["Name"], ["Relationship"]).field("Phone", "phone")
      .section("Visit").field("Reason for visit", "text", { multiline: true, height: 50 }).pair(["Referred by"], ["Primary doctor"])
      .signature("Patient / guardian signature")),
  t("medical-history", "Medical History", "personal", "Conditions, medications, allergies, surgeries and family history.", (b) =>
    b.section("Patient").pair(["Name"], ["Date of birth", "date"])
      .section("Conditions (check all that apply)").checkboxes(["Diabetes", "High blood pressure", "Heart disease", "Asthma", "Arthritis", "Thyroid", "Cancer", "Depression / anxiety", "Seizures", "Pregnant"], 2, "Condition")
      .section("Medications").table(["Medication", "Dose", "How often"], 5, "Medication")
      .field("Allergies", "text", { multiline: true, height: 36 })
      .section("Surgeries / hospital stays").table(["Procedure", "Year"], 3, "Surgery")
      .field("Family history", "text", { multiline: true, height: 40 })
      .radios("Tobacco use", ["Never", "Former", "Current"]).radios("Alcohol", ["None", "Occasional", "Regular"])
      .signature("Patient signature")),
  t("consent-to-treat", "Consent to Treatment", "personal", "Patient consent for evaluation and treatment, with financial responsibility.", (b) =>
    b.section("Patient").pair(["Name"], ["Date of birth", "date"])
      .paragraph("I consent to examination and treatment by this practice. I understand the nature of the proposed treatment has been explained, that results are not guaranteed, and that I may ask questions or withdraw consent at any time.")
      .paragraph("I understand I am financially responsible for charges not covered by my insurance, and I authorize payment of benefits directly to the provider.")
      .checkboxes(["I have read and understand this consent", "I have had the chance to ask questions"], 1, "Ack")
      .signature("Patient / guardian").pair(["Printed name"], ["Relationship to patient"])),
  t("privacy-acknowledgment", "Privacy Practices Acknowledgment", "personal", "Patient acknowledges receiving the notice of privacy practices and sets contact permissions.", (b) =>
    b.section("Patient").pair(["Name"], ["Date of birth", "date"])
      .paragraph("I acknowledge that I received or was offered a copy of this practice's Notice of Privacy Practices, which explains how my health information may be used and disclosed.")
      .section("Contact permissions").checkboxes(["Leave detailed voicemail", "Send text reminders", "Send email", "Discuss with family member below"], 1, "Permit")
      .pair(["Family member"], ["Relationship"])
      .signature("Patient / guardian")
      .section("Office use").field("If not signed, reason")),
  t("appointment-request", "Appointment Request", "personal", "Collect preferred dates, times and reason for a new appointment.", (b) =>
    b.section("Patient").pair(["Name"], ["Date of birth", "date"]).pair(["Phone", "phone"], ["Email", "email"])
      .radios("New or returning?", ["New", "Returning"])
      .section("Preferred times").pair(["First choice", "date"], ["Time"]).pair(["Second choice", "date"], ["Time"])
      .checkboxes(["Mornings", "Afternoons", "Evenings", "Weekends"], 4, "Pref")
      .field("Reason for appointment", "text", { multiline: true, height: 50 })),
  t("release-of-records", "Authorization to Release Records", "personal", "Patient authorizes sending health records to another provider or person.", (b) =>
    b.section("Patient").pair(["Name"], ["Date of birth", "date"])
      .section("Release to").field("Name / organization").field("Address").pair(["Phone", "phone"], ["Fax"])
      .section("Records").checkboxes(["Complete record", "Visit notes", "Lab results", "Imaging", "Billing", "Other"], 3, "Records")
      .pair(["From date", "date"], ["To date", "date"]).dropdown("Purpose", ["Continuing care", "Insurance", "Legal", "Personal", "Other"])
      .field("Authorization expires", "date")
      .paragraph("I may revoke this authorization in writing at any time, except for information already released.")
      .signature("Patient / guardian")),
  t("wellness-client-intake", "Wellness Client Intake", "personal", "For therapists, trainers, salons and spas: goals, health notes and consent.", (b) =>
    contact(b.section("Client")).pair(["Date of birth", "date"], ["Occupation"])
      .section("Goals").field("What would you like help with?", "text", { multiline: true, height: 50 })
      .section("Health notes").checkboxes(["Allergies / sensitivities", "Skin conditions", "Recent injury", "Pregnant", "Heart condition", "Taking medication"], 2, "Health")
      .field("Details", "text", { multiline: true, height: 40 })
      .radios("How did you hear about us?", ["Friend", "Online", "Social media", "Other"])
      .checkboxes(["I agree to the cancellation policy", "I consent to the services discussed"], 1, "Consent")
      .signature("Client signature")),
  t("telehealth-consent", "Telehealth Consent", "personal", "Consent for video or phone visits, including privacy and technology limits.", (b) =>
    b.section("Patient").pair(["Name"], ["Date of birth", "date"]).pair(["Phone", "phone"], ["Location during visits"])
      .paragraph("I consent to receive care by video or phone. I understand telehealth has limits, that technical problems may interrupt a visit, and that I can choose an in-person visit instead. I will join from a private place.")
      .checkboxes(["I understand emergencies need 911, not telehealth", "I agree to these terms"], 1, "Ack")
      .signature("Patient / guardian")),
];

const eventsSchools: Template[] = [
  t("volunteer-signup", "Volunteer Sign-Up", "education", "Recruit volunteers with availability, skills and emergency contact.", (b) =>
    contact(b.section("Volunteer")).radios("Age group", ["Under 18", "18-64", "65+"])
      .section("Availability").checkboxes(["Weekday mornings", "Weekday afternoons", "Evenings", "Weekends"], 2, "Avail")
      .section("Interests").checkboxes(["Set-up / clean-up", "Registration desk", "Food service", "Activities", "Driving", "Fundraising"], 2, "Interest")
      .field("Skills or experience", "text", { multiline: true, height: 40 })
      .section("Emergency contact").pair(["Name"], ["Phone", "phone"])
      .signature("Volunteer signature")),
  t("field-trip-form", "Field Trip Permission & Medical", "education", "Parent permission plus medical, allergy and pickup details for a trip.", (b) =>
    b.section("Trip").pair(["Destination"], ["Date", "date"]).pair(["Depart"], ["Return"]).pair(["Cost"], ["Transport"])
      .section("Student").pair(["Student name"], ["Grade / class"])
      .field("Allergies / medical needs", "text", { multiline: true, height: 40 }).field("Medications to bring")
      .section("Parent / guardian").pair(["Name"], ["Phone", "phone"]).pair(["Alternate contact"], ["Alt. phone", "phone"])
      .radios("Can chaperone?", ["Yes", "No"])
      .paragraph("I give permission for my child to attend this trip and authorize staff to seek emergency medical treatment if I can't be reached.")
      .signature("Parent / guardian")),
  t("vendor-booth-application", "Vendor Booth Application", "business", "Accept vendors for a fair or market: products, booth size, power and fees.", (b) =>
    contact(b.section("Vendor")).field("Business name").pair(["Website"], ["Tax / seller ID"])
      .section("Booth").dropdown("Booth size", ["10x10", "10x20", "Table only", "Food truck"]).radios("Electricity needed?", ["Yes", "No"])
      .field("Products sold", "text", { multiline: true, height: 50 })
      .checkboxes(["Food vendor (permit attached)", "Insurance certificate attached", "Need tent / table"], 1, "Vendor")
      .pair(["Booth fee"], ["Payment method"])
      .signature("Vendor signature")),
  t("event-sponsorship", "Sponsorship Commitment", "business", "Confirm a sponsor's level, benefits, logo and payment.", (b) =>
    b.section("Sponsor").pair(["Company"], ["Contact"]).pair(["Phone", "phone"], ["Email", "email"]).field("Address")
      .section("Sponsorship").pair(["Event"], ["Event date", "date"]).radios("Level", ["Bronze", "Silver", "Gold", "Platinum"]).pair(["Amount"], ["In-kind value"])
      .checkboxes(["Logo on signage", "Logo on website", "Booth space", "Social media mention", "Tickets included"], 2, "Benefit")
      .radios("Payment", ["Check", "Card", "Invoice"])
      .signature("Sponsor signature").signature("Organizer")),
  t("photo-release", "Photo & Media Release", "education", "Permission to use photos and video of a participant (or their child).", (b) =>
    b.section("Participant").pair(["Name"], ["Age (if minor)"]).field("Event / program")
      .paragraph("I grant permission to use photographs, video and recordings of the participant for newsletters, websites, social media and promotional materials, without payment.")
      .radios("Use of name", ["First name only", "Full name", "No name"])
      .radios("Permission", ["I give permission", "I do not give permission"])
      .signature("Participant / parent or guardian").pair(["Printed name"], ["Phone", "phone"])),
  t("liability-waiver", "Activity Waiver & Release", "personal", "Participant acknowledges risks of an activity and releases the organizer.", (b) =>
    b.section("Participant").pair(["Name"], ["Date of birth", "date"]).pair(["Phone", "phone"], ["Email", "email"]).field("Activity / event")
      .paragraph("I understand that this activity involves risks, including injury. I voluntarily participate and assume these risks. I release the organizer, its staff and volunteers from claims arising from my participation, except those caused by gross negligence. Laws on waivers vary; have this reviewed for your location.")
      .section("Emergency contact").pair(["Name"], ["Phone", "phone"]).field("Medical conditions")
      .signature("Participant").signature("Parent / guardian (if under 18)")),
  t("class-registration", "Class / Camp Registration", "education", "Register a child for a class or camp: sessions, health, pickup and payment.", (b) =>
    b.section("Child").pair(["Child's name"], ["Date of birth", "date"]).pair(["Grade"], ["T-shirt size"])
      .section("Sessions").table(["Session / class", "Dates", "Fee"], 4, "Session")
      .section("Parent / guardian").pair(["Name"], ["Phone", "phone"]).pair(["Email", "email"], ["Address"])
      .section("Health and pickup").field("Allergies / medical needs", "text", { multiline: true, height: 36 })
      .table(["Authorized pickup", "Relationship", "Phone"], 3, "Pickup")
      .pair(["Total due"], ["Amount paid"])
      .signature("Parent / guardian")),
  t("attendance-sheet", "Attendance Sign-In Sheet", "education", "Sign-in / sign-out sheet for classes, meetings and events.", (b) =>
    b.section("Session").pair(["Event / class"], ["Date", "date"]).pair(["Leader"], ["Location"])
      .table(["Name", "Time in", "Time out", "Initials"], 22, "Row")),
];

export const PACKS: Record<string, Template[]> = {
  "small-business": smallBusiness,
  landlord,
  contractor,
  "health-intake": healthIntake,
  "events-schools": eventsSchools,
};
