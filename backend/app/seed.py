"""Realistic seed dataset for Aarohan '26 (FestRescue)."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import (
    AlertItem,
    ChangeLog,
    CrisisSnapshot,
    Event,
    EventVolunteer,
    FestivalConfig,
    Speaker,
    Sponsor,
    Venue,
    Volunteer,
)


def slot_to_time(slot: int, day_start_hour: int = 9, slot_minutes: int = 30) -> str:
    total_minutes = day_start_hour * 60 + slot * slot_minutes
    hh = total_minutes // 60
    mm = total_minutes % 60
    return f"{hh:02d}:{mm:02d}"


VENUES_DATA = [
    {
        "id": "VEN-01",
        "name": "Main Auditorium",
        "building": "Academic Block A",
        "floor": "Ground",
        "venue_type": "auditorium",
        "capacity": 600,
        "open_slot": 0,   # 09:00
        "close_slot": 24, # 21:00
        "setup_cost": 12000,
        "min_venue_staff": 3,
        "restrictions": ["No food or drinks inside", "Acoustic PA system mandatory"],
        "amenities": ["Line-array audio", "4K LED backdrop", "Green room", "Backup generator"],
    },
    {
        "id": "VEN-02",
        "name": "Open Air Amphitheatre",
        "building": "South Quadrangle",
        "floor": "Outdoor",
        "venue_type": "amphitheatre",
        "capacity": 800,
        "open_slot": 2,   # 10:00
        "close_slot": 24, # 21:00
        "setup_cost": 14000,
        "min_venue_staff": 4,
        "restrictions": ["Weather sensitive", "Sound curfew at 21:00"],
        "amenities": ["Stage rigging", "Concert lighting", "Crowd barricades", "Dual power drops"],
    },
    {
        "id": "VEN-03",
        "name": "Innovation Hall",
        "building": "Tech Centre",
        "floor": "2nd Floor",
        "venue_type": "workshop_hall",
        "capacity": 240,
        "open_slot": 0,   # 09:00
        "close_slot": 20, # 19:00
        "setup_cost": 6500,
        "min_venue_staff": 2,
        "restrictions": ["Flat floor seating", "HVAC dependent"],
        "amenities": ["Dual projectors", "High-density Wi-Fi", "Power strips at tables", "Wireless mics"],
    },
    {
        "id": "VEN-04",
        "name": "Seminar Room A",
        "building": "Academic Block B",
        "floor": "1st Floor",
        "venue_type": "workshop_hall",
        "capacity": 120,
        "open_slot": 0,   # 09:00
        "close_slot": 20, # 19:00
        "setup_cost": 3500,
        "min_venue_staff": 1,
        "restrictions": ["Strict fire-code limit: 120", "Tiered seating"],
        "amenities": ["Projector", "Collar mic", "Whiteboard wall", "AC"],
    },
    {
        "id": "VEN-05",
        "name": "Lecture Theatre B",
        "building": "Academic Block B",
        "floor": "2nd Floor",
        "venue_type": "workshop_hall",
        "capacity": 220,
        "open_slot": 0,   # 09:00
        "close_slot": 22, # 20:00
        "setup_cost": 5500,
        "min_venue_staff": 2,
        "restrictions": ["No pyrotechnics", "AV check 15 min prior"],
        "amenities": ["Dual laser projectors", "Stepped theatre seating", "Wi-Fi 6", "Recording rig"],
    },
    {
        "id": "VEN-06",
        "name": "Robotics & Makers Lab",
        "building": "Mechanical Wing",
        "floor": "Ground",
        "venue_type": "lab",
        "capacity": 100,
        "open_slot": 0,   # 09:00
        "close_slot": 20, # 19:00
        "setup_cost": 4000,
        "min_venue_staff": 2,
        "restrictions": ["Safety goggles required", "High-voltage bench supervision"],
        "amenities": ["3-phase power", "Test arena mat", "Soldering bays", "First-aid kit"],
    },
    {
        "id": "VEN-07",
        "name": "CS Compute Lab 1",
        "building": "IT Block",
        "floor": "3rd Floor",
        "venue_type": "lab",
        "capacity": 110,
        "open_slot": 0,   # 09:00
        "close_slot": 22, # 20:00
        "setup_cost": 4000,
        "min_venue_staff": 2,
        "restrictions": ["No open liquids near workstations", "UPS load monitoring"],
        "amenities": ["110 Linux workstations", "Gigabit LAN", "Dedicated judging desk", "Projector"],
    },
    {
        "id": "VEN-08",
        "name": "Design Studio",
        "building": "Architecture Annex",
        "floor": "1st Floor",
        "venue_type": "studio",
        "capacity": 90,
        "open_slot": 0,   # 09:00
        "close_slot": 18, # 18:00
        "setup_cost": 3000,
        "min_venue_staff": 1,
        "restrictions": ["Blackout blinds for screenings", "No heavy equipment"],
        "amenities": ["Color-calibrated screen", "Drafting tables", "Track lighting", "Sound dampening"],
    },
    {
        "id": "VEN-09",
        "name": "Central Courtyard",
        "building": "Campus Core",
        "floor": "Outdoor",
        "venue_type": "courtyard",
        "capacity": 400,
        "open_slot": 0,   # 09:00
        "close_slot": 22, # 20:00
        "setup_cost": 5500,
        "min_venue_staff": 3,
        "restrictions": ["Canopy tents required for afternoon sun", "Keep emergency lane clear"],
        "amenities": ["20 power outlets", "Portable PA", "Registration canopy", "Wayfinding signposts"],
    },
    {
        "id": "VEN-10",
        "name": "Conference Suite C",
        "building": "Admin Block",
        "floor": "2nd Floor",
        "venue_type": "conference",
        "capacity": 80,
        "open_slot": 0,   # 09:00
        "close_slot": 18, # 18:00
        "setup_cost": 2500,
        "min_venue_staff": 1,
        "restrictions": ["Quiet zone", "Formal seating only"],
        "amenities": ["Round-table mic loop", "Smart display", "Pantry access", "Acoustic glass"],
    },
]

SPEAKERS_DATA = [
    {"id": "SPK-01", "name": "Dr. Kavita Deshmukh", "title": "Director & Chief Guest", "organization": "National Institute of Engineering & Design", "email": "k.deshmukh@nied.edu.in", "available_days": [1, 2]},
    {"id": "SPK-02", "name": "Rohan Kulkarni", "title": "Principal Systems Architect", "organization": "Razorpay Engineering", "email": "rohan.k@razorpay.example", "available_days": [1, 2]},
    {"id": "SPK-03", "name": "Ananya Iyer", "title": "Staff ML Engineer", "organization": "Sarvam AI Labs", "email": "ananya@sarvamlabs.example", "available_days": [1, 2]},
    {"id": "SPK-04", "name": "Prof. Vikramaditya Rao", "title": "Chair, Autonomous Robotics", "organization": "IISc Bengaluru", "email": "vrao@iisc.example", "available_days": [1, 2]},
    {"id": "SPK-05", "name": "Meera Nair", "title": "VP of Product Design", "organization": "Cred Studio", "email": "meera.n@cred.example", "available_days": [1, 2]},
    {"id": "SPK-06", "name": "Siddharth Menon", "title": "Co-Founder & CTO", "organization": "Kinetix Cloud", "email": "sid@kinetix.example", "available_days": [1, 2]},
    {"id": "SPK-07", "name": "Priya Subramanian", "title": "General Partner", "organization": "Deccan Seed Ventures", "email": "priya@deccanseed.example", "available_days": [1, 2]},
    {"id": "SPK-08", "name": "Arjun Chatterjee", "title": "Security Researcher", "organization": "CloudShield India", "email": "arjun@cloudshield.example", "available_days": [1, 2]},
    {"id": "SPK-09", "name": "Dr. Harshad Joshi", "title": "Associate Professor, Economics", "organization": "IIM Ahmedabad", "email": "hjoshi@iima.example", "available_days": [1, 2]},
    {"id": "SPK-10", "name": "Nandini Bose", "title": "Documentary Filmmaker", "organization": "Mumbadevi Collective", "email": "nandini@collective.example", "available_days": [1, 2]},
    {"id": "SPK-11", "name": "Karthik Reddy", "title": "Developer Advocate", "organization": "Postman", "email": "karthik@postman.example", "available_days": [1, 2]},
    {"id": "SPK-12", "name": "Tanvi Sharma", "title": "Lead Vocalist & Judge", "organization": "Indigo Folk Collective", "email": "tanvi@indigofolk.example", "available_days": [1, 2]},
]

SPONSORS_DATA = [
    {"id": "SPN-01", "name": "Razorpay Campus Tech", "tier": "Title Sponsor", "contribution": 150000, "contact_person": "Aakash Malhotra", "sponsored_track": "Hackathon & Main Stage"},
    {"id": "SPN-02", "name": "Infosys Springboard", "tier": "Technology Partner", "contribution": 90000, "contact_person": "Deepika Raman", "sponsored_track": "Workshops & Coding"},
    {"id": "SPN-03", "name": "Red Bull Collegiate", "tier": "Cultural Partner", "contribution": 60000, "contact_person": "Kunal Oberoi", "sponsored_track": "Amphitheatre & Bands"},
    {"id": "SPN-04", "name": "Postman Student Programs", "tier": "Track Partner", "contribution": 50000, "contact_person": "Shruti Bansal", "sponsored_track": "Developer Labs & APIs"},
]


def _build_volunteers() -> list[dict]:
    profiles = [
        # Stage Ops (9) — Audio/AV, Stage Mgmt
        ("Aarav Mehta", "ECE", "3rd Year", "Stage Ops", ["Audio/AV", "Stage Mgmt"], 0, 24, "Full Day"),
        ("Ishaan Kapoor", "ECE", "4th Year", "Stage Ops", ["Audio/AV", "Technical"], 0, 24, "Full Day"),
        ("Diya Krishnan", "Media", "2nd Year", "Stage Ops", ["Stage Mgmt", "Hospitality"], 0, 24, "Full Day"),
        ("Kabir Malhotra", "EEE", "3rd Year", "Stage Ops", ["Audio/AV", "Stage Mgmt"], 0, 24, "Full Day"),
        ("Riya Sen", "Design", "2nd Year", "Stage Ops", ["Stage Mgmt", "Media"], 0, 14, "Morning"),
        ("Devansh Agarwal", "ECE", "3rd Year", "Stage Ops", ["Audio/AV", "Logistics"], 10, 24, "Afternoon"),
        ("Neha Patil", "Media", "4th Year", "Stage Ops", ["Stage Mgmt", "Audio/AV"], 0, 24, "Full Day"),
        ("Samarth Verma", "EEE", "2nd Year", "Stage Ops", ["Audio/AV", "Technical"], 0, 24, "Full Day"),
        ("Aditi Rao", "Mech", "3rd Year", "Stage Ops", ["Stage Mgmt", "Logistics"], 10, 24, "Afternoon"),
        # Tech Crew (9) — Technical, Audio/AV
        ("Pranav Joshi", "CSE", "4th Year", "Tech Crew", ["Technical", "Audio/AV"], 0, 24, "Full Day"),
        ("Sneha Kulkarni", "CSE", "3rd Year", "Tech Crew", ["Technical", "Registration"], 0, 24, "Full Day"),
        ("Vikram Soni", "IT", "3rd Year", "Tech Crew", ["Technical", "Audio/AV"], 0, 24, "Full Day"),
        ("Anjali Gupta", "CSE", "2nd Year", "Tech Crew", ["Technical", "Logistics"], 0, 24, "Full Day"),
        ("Raghav Bansal", "IT", "4th Year", "Tech Crew", ["Technical", "Stage Mgmt"], 0, 24, "Full Day"),
        ("Tanya Deshpande", "ECE", "3rd Year", "Tech Crew", ["Technical", "Audio/AV"], 0, 24, "Full Day"),
        ("Harshvardhan Gill", "CSE", "3rd Year", "Tech Crew", ["Technical", "Security"], 0, 14, "Morning"),
        ("Pooja Iyer", "IT", "2nd Year", "Tech Crew", ["Technical", "Media"], 10, 24, "Afternoon"),
        ("Nikhil Chawla", "ECE", "4th Year", "Tech Crew", ["Technical", "Audio/AV"], 0, 24, "Full Day"),
        # Logistics Core (9) — Logistics, Security
        ("Arjun Nair", "Civil", "4th Year", "Logistics Core", ["Logistics", "Security"], 0, 24, "Full Day"),
        ("Siddhi Pawar", "Mech", "3rd Year", "Logistics Core", ["Logistics", "Stage Mgmt"], 0, 24, "Full Day"),
        ("Karan Thakur", "Civil", "3rd Year", "Logistics Core", ["Security", "Logistics"], 0, 24, "Full Day"),
        ("Manish Tiwari", "Mech", "4th Year", "Logistics Core", ["Logistics", "Security"], 0, 24, "Full Day"),
        ("Bhavna Jain", "Chem", "2nd Year", "Logistics Core", ["Logistics", "Registration"], 0, 24, "Full Day"),
        ("Yashwant Singh", "Civil", "3rd Year", "Logistics Core", ["Security", "Logistics"], 0, 24, "Full Day"),
        ("Shreya Mishra", "Mech", "2nd Year", "Logistics Core", ["Logistics", "Hospitality"], 0, 14, "Morning"),
        ("Omkar Gokhale", "EEE", "3rd Year", "Logistics Core", ["Security", "Technical"], 10, 24, "Afternoon"),
        ("Ritu Chauhan", "Civil", "4th Year", "Logistics Core", ["Logistics", "Security"], 0, 24, "Full Day"),
        # Hospitality Desk (8) — Hospitality, Registration
        ("Meghna Pillai", "Mgmt", "3rd Year", "Hospitality Desk", ["Hospitality", "Registration"], 0, 24, "Full Day"),
        ("Varun Khanna", "Mgmt", "4th Year", "Hospitality Desk", ["Hospitality", "Logistics"], 0, 24, "Full Day"),
        ("Simran Kaur", "Arch", "2nd Year", "Hospitality Desk", ["Hospitality", "Media"], 0, 24, "Full Day"),
        ("Aditya Hegde", "Chem", "3rd Year", "Hospitality Desk", ["Hospitality", "Security"], 0, 24, "Full Day"),
        ("Kritika Sharma", "Mgmt", "3rd Year", "Hospitality Desk", ["Hospitality", "Registration"], 0, 24, "Full Day"),
        ("Nitin Dubey", "Biotech", "2nd Year", "Hospitality Desk", ["Hospitality", "Logistics"], 0, 14, "Morning"),
        ("Aparna Menon", "Arch", "4th Year", "Hospitality Desk", ["Hospitality", "Stage Mgmt"], 10, 24, "Afternoon"),
        ("Gaurav Pandey", "Mgmt", "3rd Year", "Hospitality Desk", ["Hospitality", "Registration"], 0, 24, "Full Day"),
        # Registration & Help (8) — Registration, Logistics
        ("Kavya Shetty", "CSE", "2nd Year", "Registration & Help", ["Registration", "Hospitality"], 0, 24, "Full Day"),
        ("Rohan Das", "IT", "2nd Year", "Registration & Help", ["Registration", "Technical"], 0, 24, "Full Day"),
        ("Ishita Banerjee", "Econ", "3rd Year", "Registration & Help", ["Registration", "Logistics"], 0, 24, "Full Day"),
        ("Tarun Bhatia", "Econ", "4th Year", "Registration & Help", ["Registration", "Logistics"], 0, 24, "Full Day"),
        ("Palak Arora", "Biotech", "2nd Year", "Registration & Help", ["Registration", "Hospitality"], 0, 24, "Full Day"),
        ("Mayank Saxena", "Chem", "3rd Year", "Registration & Help", ["Registration", "Security"], 0, 24, "Full Day"),
        ("Divya Nambiar", "Mgmt", "3rd Year", "Registration & Help", ["Registration", "Media"], 0, 14, "Morning"),
        ("Saurabh Kulkarni", "IT", "3rd Year", "Registration & Help", ["Registration", "Logistics"], 10, 24, "Afternoon"),
        # Media & Comms (7) — Media, Hospitality
        ("Zoya Siddiqui", "Media", "4th Year", "Media & Comms", ["Media", "Stage Mgmt"], 0, 24, "Full Day"),
        ("Akshay Menon", "Media", "3rd Year", "Media & Comms", ["Media", "Audio/AV"], 0, 24, "Full Day"),
        ("Radhika Venkatesh", "Arch", "3rd Year", "Media & Comms", ["Media", "Hospitality"], 0, 24, "Full Day"),
        ("Keshav Reddy", "Design", "2nd Year", "Media & Comms", ["Media", "Technical"], 0, 24, "Full Day"),
        ("Nandita Roy", "Media", "3rd Year", "Media & Comms", ["Media", "Registration"], 0, 24, "Full Day"),
        ("Dhruv Sethi", "Design", "4th Year", "Media & Comms", ["Media", "Stage Mgmt"], 0, 24, "Full Day"),
        ("Aisha Khan", "Media", "2nd Year", "Media & Comms", ["Media", "Hospitality"], 0, 24, "Full Day"),
    ]
    result = []
    for idx, (name, dept, year, team, skills, s_start, s_end, s_label) in enumerate(profiles, start=1):
        result.append(
            {
                "id": f"VOL-{idx:02d}",
                "name": name,
                "department": dept,
                "year": year,
                "phone": f"+91 98200 {10000 + idx * 37:05d}",
                "team": team,
                "skills": skills,
                "available": True,
                "available_days": [1, 2],
                "shift_start_slot": s_start,
                "shift_end_slot": s_end,
                "shift_label": s_label,
                "max_hours_per_day": 10 if s_label == "Full Day" else 6,
            }
        )
    return result


# 30 realistic events across 2 days (slot 0 = 09:00, 1 slot = 30 min)
# 5 completed events on Day 1 morning (09:00-10:30), locked & immutable.
# Total initial planned cost (event_cost + venue.setup_cost) = ~₹4,46,500 (<= ₹5,00,000 budget).
EVENTS_DATA = [
    # --- DAY 1 COMPLETED (5 events, locked) ---
    {
        "id": "EVT-01",
        "name": "Inaugural Ceremony & Lamp Lighting",
        "category": "Ceremony",
        "description": "Official opening of Aarohan '26 with chief guest address and festival charter unveiling.",
        "priority": "critical",
        "status": "completed",
        "day": 1,
        "start_slot": 0,      # 09:00-10:00
        "duration_slots": 2,
        "attendee_count": 520,
        "required_skills": ["Stage Mgmt", "Audio/AV"],
        "allowed_venue_types": ["auditorium"],
        "min_volunteers": 4,
        "event_cost": 14000,
        "speaker_id": "SPK-01",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-01",
        "is_locked": True,
        "decision_reason": "Completed before crisis window. Locked to preserve historical record.",
    },
    {
        "id": "EVT-02",
        "name": "Participant Check-in & Badge Desk",
        "category": "Operations",
        "description": "Morning registration, kit distribution, and wristband verification for 1,200 early arrivals.",
        "priority": "critical",
        "status": "completed",
        "day": 1,
        "start_slot": 0,      # 09:00-10:30
        "duration_slots": 3,
        "attendee_count": 350,
        "required_skills": ["Registration", "Hospitality"],
        "allowed_venue_types": ["courtyard"],
        "min_volunteers": 4,
        "event_cost": 6500,
        "speaker_id": None,
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-09",
        "is_locked": True,
        "decision_reason": "Completed before crisis window. Locked to preserve historical record.",
    },
    {
        "id": "EVT-03",
        "name": "Robotics Safety & Arena Briefing",
        "category": "Technical",
        "description": "Mandatory inspection, LiPo battery safety briefing, and weight checks for bot teams.",
        "priority": "high",
        "status": "completed",
        "day": 1,
        "start_slot": 0,      # 09:00-10:00
        "duration_slots": 2,
        "attendee_count": 85,
        "required_skills": ["Technical", "Security"],
        "allowed_venue_types": ["lab"],
        "min_volunteers": 2,
        "event_cost": 3500,
        "speaker_id": "SPK-04",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-06",
        "is_locked": True,
        "decision_reason": "Completed before crisis window. Locked to preserve historical record.",
    },
    {
        "id": "EVT-04",
        "name": "CodeSprint Prelim Round 1",
        "category": "Competition",
        "description": "Algorithmic programming qualifiers across 55 paired workstation teams.",
        "priority": "high",
        "status": "completed",
        "day": 1,
        "start_slot": 0,      # 09:00-10:30
        "duration_slots": 3,
        "attendee_count": 100,
        "required_skills": ["Technical"],
        "allowed_venue_types": ["lab"],
        "min_volunteers": 2,
        "event_cost": 5500,
        "speaker_id": None,
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-07",
        "is_locked": True,
        "decision_reason": "Completed before crisis window. Locked to preserve historical record.",
    },
    {
        "id": "EVT-05",
        "name": "Sponsor & Faculty Welcome Coffee",
        "category": "Networking",
        "description": "Private briefing and hospitality lounge for title sponsors, judges, and faculty leads.",
        "priority": "medium",
        "status": "completed",
        "day": 1,
        "start_slot": 2,      # 10:00-10:30
        "duration_slots": 1,
        "attendee_count": 55,
        "required_skills": ["Hospitality"],
        "allowed_venue_types": ["conference"],
        "min_volunteers": 2,
        "event_cost": 4000,
        "speaker_id": None,
        "dependency_event_id": "EVT-01",
        "assigned_venue_id": "VEN-10",
        "is_locked": True,
        "decision_reason": "Completed before crisis window. Locked to preserve historical record.",
    },

    # --- DAY 1 UPCOMING (10 events) ---
    {
        "id": "EVT-06",
        "name": "Keynote: Scaling Distributed Payments",
        "category": "Keynote",
        "description": "Deep-dive on fault-tolerant ledger systems handling 20,000 TPS at festival peak.",
        "priority": "critical",
        "status": "scheduled",
        "day": 1,
        "start_slot": 3,      # 10:30-11:30
        "duration_slots": 2,
        "attendee_count": 480,
        "required_skills": ["Audio/AV", "Stage Mgmt"],
        "allowed_venue_types": ["auditorium"],
        "min_volunteers": 3,
        "event_cost": 12000,
        "speaker_id": "SPK-02",
        "dependency_event_id": "EVT-01",
        "assigned_venue_id": "VEN-01",
    },
    {
        "id": "EVT-07",
        "name": "Design Systems & Craft Workshop",
        "category": "Workshop",
        "description": "Hands-on session covering typography scales, accessible palettes, and UI tokens.",
        "priority": "medium",
        "status": "scheduled",
        "day": 1,
        "start_slot": 3,      # 10:30-12:00
        "duration_slots": 3,
        "attendee_count": 75,
        "required_skills": ["Technical", "Hospitality"],
        "allowed_venue_types": ["studio", "workshop_hall"],
        "min_volunteers": 2,
        "event_cost": 6500,
        "speaker_id": "SPK-05",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-08",
    },
    {
        "id": "EVT-08",
        "name": "Inter-College Policy Debate",
        "category": "Literary",
        "description": "Parliamentary debate rounds evaluating AI regulation and open-source governance.",
        "priority": "low",
        "status": "scheduled",
        "day": 1,
        "start_slot": 4,      # 11:00-12:30
        "duration_slots": 3,
        "attendee_count": 65,
        "required_skills": ["Logistics", "Hospitality"],
        "allowed_venue_types": ["conference", "studio"],
        "min_volunteers": 2,
        "event_cost": 9500,
        "speaker_id": "SPK-09",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-10",
    },
    {
        "id": "EVT-09",
        "name": "RoboWars Quarter-Finals",
        "category": "Competition",
        "description": "15 kg combat robots compete in bracket elimination inside the reinforced arena.",
        "priority": "high",
        "status": "scheduled",
        "day": 1,
        "start_slot": 4,      # 11:00-13:00
        "duration_slots": 4,
        "attendee_count": 90,
        "required_skills": ["Technical", "Security"],
        "allowed_venue_types": ["lab"],
        "min_volunteers": 3,
        "event_cost": 9000,
        "speaker_id": "SPK-04",
        "dependency_event_id": "EVT-03",
        "assigned_venue_id": "VEN-06",
    },
    {
        "id": "EVT-10",
        "name": "Startup Expo & Demo Stalls",
        "category": "Exhibition",
        "description": "22 student-founded ventures showcase live hardware and SaaS prototypes to investors.",
        "priority": "high",
        "status": "scheduled",
        "day": 1,
        "start_slot": 6,      # 12:00-14:30
        "duration_slots": 5,
        "attendee_count": 320,
        "required_skills": ["Logistics", "Registration"],
        "allowed_venue_types": ["courtyard"],
        "min_volunteers": 3,
        "event_cost": 8500,
        "speaker_id": None,
        "dependency_event_id": "EVT-02",
        "assigned_venue_id": "VEN-09",
    },
    {
        "id": "EVT-11",
        "name": "Applied AI & Systems Workshop",
        "category": "Workshop",
        "description": "Flagship 200-seat intensive workshop on inference optimization, RAG evaluation, and production deployment.",
        "priority": "high",
        "status": "scheduled",
        "day": 1,
        "start_slot": 7,      # 12:30-14:30
        "duration_slots": 4,
        "attendee_count": 200,
        "required_skills": ["Technical", "Audio/AV"],
        "allowed_venue_types": ["workshop_hall", "auditorium"],
        "min_volunteers": 3,
        "event_cost": 10000,
        "speaker_id": "SPK-03",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-03",   # Innovation Hall (cap 240) — Demo Crisis closes VEN-03!
        "is_demo_target": True,
    },
    {
        "id": "EVT-12",
        "name": "API Engineering Bootcamp",
        "category": "Workshop",
        "description": "Practical contract-testing, rate-limiting, and observability lab with Postman mentors.",
        "priority": "medium",
        "status": "scheduled",
        "day": 1,
        "start_slot": 5,      # 11:30-13:30
        "duration_slots": 4,
        "attendee_count": 95,
        "required_skills": ["Technical"],
        "allowed_venue_types": ["lab", "workshop_hall"],
        "min_volunteers": 2,
        "event_cost": 7000,
        "speaker_id": "SPK-11",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-07",
    },
    {
        "id": "EVT-13",
        "name": "Campus Quiz Prelims",
        "category": "Literary",
        "description": "Written elimination round for the flagship general & tech quiz championship.",
        "priority": "low",
        "status": "scheduled",
        "day": 1,
        "start_slot": 10,     # 14:00-15:30
        "duration_slots": 3,
        "attendee_count": 110,
        "required_skills": ["Registration", "Logistics"],
        "allowed_venue_types": ["workshop_hall", "conference"],
        "min_volunteers": 2,
        "event_cost": 6500,
        "speaker_id": None,
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-04",   # Seminar Room A (cap 120)
    },
    {
        "id": "EVT-14",
        "name": "Indie Short Film Screening",
        "category": "Cultural",
        "description": "Curated screening of 6 student-directed shorts followed by Q&A with Nandini Bose.",
        "priority": "low",
        "status": "scheduled",
        "day": 1,
        "start_slot": 10,     # 14:00-16:00
        "duration_slots": 4,
        "attendee_count": 80,
        "required_skills": ["Audio/AV", "Media"],
        "allowed_venue_types": ["studio", "conference"],
        "min_volunteers": 2,
        "event_cost": 10500,
        "speaker_id": "SPK-10",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-08",
    },
    {
        "id": "EVT-15",
        "name": "Battle of Bands — Heats",
        "category": "Cultural",
        "description": "Eight collegiate rock and fusion bands perform live sets for three finale slots.",
        "priority": "critical",
        "status": "scheduled",
        "day": 1,
        "start_slot": 17,     # 17:30-20:00
        "duration_slots": 5,
        "attendee_count": 720,
        "required_skills": ["Audio/AV", "Stage Mgmt", "Security"],
        "allowed_venue_types": ["amphitheatre"],
        "min_volunteers": 5,
        "event_cost": 16000,
        "speaker_id": "SPK-12",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-02",
    },

    # --- DAY 2 EVENTS (15 events) ---
    {
        "id": "EVT-16",
        "name": "Hackathon Kickoff & Problem Drop",
        "category": "Competition",
        "description": "Opening briefing for the 24-team sprint across fintech, climate, and campus ops tracks.",
        "priority": "critical",
        "status": "scheduled",
        "day": 2,
        "start_slot": 0,      # 09:00-10:00
        "duration_slots": 2,
        "attendee_count": 105,
        "required_skills": ["Technical", "Registration"],
        "allowed_venue_types": ["lab"],
        "min_volunteers": 2,
        "event_cost": 6500,
        "speaker_id": "SPK-06",
        "dependency_event_id": "EVT-04",
        "assigned_venue_id": "VEN-07",
    },
    {
        "id": "EVT-17",
        "name": "Cloud Security & CTF Briefing",
        "category": "Workshop",
        "description": "Offensive security workshop covering container escapes, IAM misconfigs, and live CTF setup.",
        "priority": "high",
        "status": "scheduled",
        "day": 2,
        "start_slot": 1,      # 09:30-11:30
        "duration_slots": 4,
        "attendee_count": 170,
        "required_skills": ["Technical", "Audio/AV"],
        "allowed_venue_types": ["workshop_hall", "auditorium"],
        "min_volunteers": 2,
        "event_cost": 8500,
        "speaker_id": "SPK-08",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-03",
    },
    {
        "id": "EVT-18",
        "name": "Fireside: Building DeepTech in India",
        "category": "Keynote",
        "description": "Candid conversation with founders and seed investors on hardware timelines and capital.",
        "priority": "high",
        "status": "scheduled",
        "day": 2,
        "start_slot": 2,      # 10:00-11:30
        "duration_slots": 3,
        "attendee_count": 420,
        "required_skills": ["Audio/AV", "Media"],
        "allowed_venue_types": ["auditorium"],
        "min_volunteers": 3,
        "event_cost": 10000,
        "speaker_id": "SPK-07",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-01",
    },
    {
        "id": "EVT-19",
        "name": "Drone Autonomy Showcase",
        "category": "Exhibition",
        "description": "Indoor tethered swarm demonstration and waypoint navigation trials by aero clubs.",
        "priority": "medium",
        "status": "scheduled",
        "day": 2,
        "start_slot": 2,      # 10:00-12:00
        "duration_slots": 4,
        "attendee_count": 280,
        "required_skills": ["Security", "Logistics"],
        "allowed_venue_types": ["courtyard"],
        "min_volunteers": 3,
        "event_cost": 11000,
        "speaker_id": "SPK-04",
        "dependency_event_id": "EVT-03",
        "assigned_venue_id": "VEN-09",
    },
    {
        "id": "EVT-20",
        "name": "Product Case Challenge Finals",
        "category": "Competition",
        "description": "Top six teams pitch growth and retention teardowns to senior product leaders.",
        "priority": "medium",
        "status": "scheduled",
        "day": 2,
        "start_slot": 3,      # 10:30-12:30
        "duration_slots": 4,
        "attendee_count": 70,
        "required_skills": ["Hospitality", "Stage Mgmt"],
        "allowed_venue_types": ["conference", "studio"],
        "min_volunteers": 2,
        "event_cost": 9000,
        "speaker_id": "SPK-05",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-10",
    },
    {
        "id": "EVT-21",
        "name": "Street Photography Walk & Critique",
        "category": "Cultural",
        "description": "Guided visual storytelling critique reviewing Day 1 festival photo submissions.",
        "priority": "low",
        "status": "scheduled",
        "day": 2,
        "start_slot": 4,      # 11:00-12:30
        "duration_slots": 3,
        "attendee_count": 60,
        "required_skills": ["Media"],
        "allowed_venue_types": ["studio", "conference"],
        "min_volunteers": 1,
        "event_cost": 8500,
        "speaker_id": "SPK-10",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-08",
    },
    {
        "id": "EVT-22",
        "name": "RoboWars Grand Finale",
        "category": "Competition",
        "description": "Championship knockouts and awards for the combat robotics league.",
        "priority": "high",
        "status": "scheduled",
        "day": 2,
        "start_slot": 6,      # 12:00-14:00
        "duration_slots": 4,
        "attendee_count": 95,
        "required_skills": ["Technical", "Security"],
        "allowed_venue_types": ["lab"],
        "min_volunteers": 3,
        "event_cost": 10000,
        "speaker_id": None,
        "dependency_event_id": "EVT-09",
        "assigned_venue_id": "VEN-06",
    },
    {
        "id": "EVT-23",
        "name": "Economics & Market Simulation",
        "category": "Literary",
        "description": "Multi-round live mock trading and monetary policy simulation for college teams.",
        "priority": "low",
        "status": "scheduled",
        "day": 2,
        "start_slot": 8,      # 13:00-15:00
        "duration_slots": 4,
        "attendee_count": 100,
        "required_skills": ["Logistics", "Registration"],
        "allowed_venue_types": ["workshop_hall", "conference"],
        "min_volunteers": 2,
        "event_cost": 10500,
        "speaker_id": "SPK-09",
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-04",
    },
    {
        "id": "EVT-24",
        "name": "Hackathon Live Judging & Demos",
        "category": "Competition",
        "description": "Final code freeze, architecture review, and 4-minute live demos per finalist.",
        "priority": "critical",
        "status": "scheduled",
        "day": 2,
        "start_slot": 9,      # 13:30-15:30
        "duration_slots": 4,
        "attendee_count": 105,
        "required_skills": ["Technical", "Logistics"],
        "allowed_venue_types": ["lab"],
        "min_volunteers": 3,
        "event_cost": 8000,
        "speaker_id": "SPK-06",
        "dependency_event_id": "EVT-16",
        "assigned_venue_id": "VEN-07",
    },
    {
        "id": "EVT-25",
        "name": "Founders & Mentors Pitch Clinic",
        "category": "Networking",
        "description": "1-on-1 deck teardown sessions pairing Expo finalists with alumni operators.",
        "priority": "low",
        "status": "scheduled",
        "day": 2,
        "start_slot": 10,     # 14:00-15:30
        "duration_slots": 3,
        "attendee_count": 55,
        "required_skills": ["Hospitality"],
        "allowed_venue_types": ["conference", "studio"],
        "min_volunteers": 2,
        "event_cost": 9500,
        "speaker_id": "SPK-07",
        "dependency_event_id": "EVT-10",
        "assigned_venue_id": "VEN-10",
    },
    {
        "id": "EVT-26",
        "name": "Campus Quiz Grand Finals",
        "category": "Literary",
        "description": "Six-team buzzer championship hosted on stage with audience tie-breakers.",
        "priority": "medium",
        "status": "scheduled",
        "day": 2,
        "start_slot": 9,      # 13:30-15:00
        "duration_slots": 3,
        "attendee_count": 195,
        "required_skills": ["Audio/AV", "Stage Mgmt"],
        "allowed_venue_types": ["workshop_hall", "auditorium"],
        "min_volunteers": 2,
        "event_cost": 8500,
        "speaker_id": None,
        "dependency_event_id": "EVT-13",
        "assigned_venue_id": "VEN-05",
    },
    {
        "id": "EVT-27",
        "name": "Acoustic Unplugged Sundowner",
        "category": "Cultural",
        "description": "Intimate courtyard showcase featuring solo vocalists and campus ensembles.",
        "priority": "low",
        "status": "scheduled",
        "day": 2,
        "start_slot": 11,     # 14:30-16:00
        "duration_slots": 3,
        "attendee_count": 260,
        "required_skills": ["Audio/AV", "Hospitality"],
        "allowed_venue_types": ["courtyard", "amphitheatre"],
        "min_volunteers": 2,
        "event_cost": 12000,
        "speaker_id": None,
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-09",
    },
    {
        "id": "EVT-28",
        "name": "Fashion & Choreography Showcase",
        "category": "Cultural",
        "description": "Inter-college runway and contemporary dance teams on the open-air main stage.",
        "priority": "medium",
        "status": "scheduled",
        "day": 2,
        "start_slot": 12,     # 15:00-17:00
        "duration_slots": 4,
        "attendee_count": 680,
        "required_skills": ["Stage Mgmt", "Security", "Media"],
        "allowed_venue_types": ["amphitheatre"],
        "min_volunteers": 4,
        "event_cost": 12000,
        "speaker_id": None,
        "dependency_event_id": None,
        "assigned_venue_id": "VEN-02",
    },
    {
        "id": "EVT-29",
        "name": "Valedictory & Awards Ceremony",
        "category": "Ceremony",
        "description": "Prize distribution for Hackathon, RoboWars, Quiz, and Expo winners plus closing remarks.",
        "priority": "critical",
        "status": "scheduled",
        "day": 2,
        "start_slot": 15,     # 16:30-18:00
        "duration_slots": 3,
        "attendee_count": 560,
        "required_skills": ["Stage Mgmt", "Audio/AV", "Registration"],
        "allowed_venue_types": ["auditorium"],
        "min_volunteers": 4,
        "event_cost": 11500,
        "speaker_id": "SPK-01",
        "dependency_event_id": "EVT-24",
        "assigned_venue_id": "VEN-01",
    },
    {
        "id": "EVT-30",
        "name": "Pro-Night Finale Concert",
        "category": "Cultural",
        "description": "Closing festival concert featuring Indigo Folk Collective and Battle of Bands winners.",
        "priority": "critical",
        "status": "scheduled",
        "day": 2,
        "start_slot": 19,     # 18:30-21:00
        "duration_slots": 5,
        "attendee_count": 780,
        "required_skills": ["Audio/AV", "Stage Mgmt", "Security"],
        "allowed_venue_types": ["amphitheatre"],
        "min_volunteers": 5,
        "event_cost": 20000,
        "speaker_id": "SPK-12",
        "dependency_event_id": "EVT-15",
        "assigned_venue_id": "VEN-02",
    },
]

PRIORITY_SCORES = {"critical": 10, "high": 5, "medium": 2, "low": 1}


def assign_initial_volunteers(db: Session) -> None:
    """Deterministically assign non-overlapping, skill-matched volunteers to all events."""
    db.query(EventVolunteer).delete()
    volunteers = db.query(Volunteer).order_by(Volunteer.id).all()
    events = db.query(Event).order_by(Event.day, Event.start_slot, Event.id).all()

    # Track occupied intervals per volunteer: vol_id -> list of (day, start, end)
    busy: dict[str, list[tuple[int, int, int]]] = {v.id: [] for v in volunteers}
    load: dict[str, int] = {v.id: 0 for v in volunteers}

    for ev in events:
        if ev.status == "cancelled":
            continue
        start = ev.start_slot
        end = ev.start_slot + ev.duration_slots
        req_skills = set(ev.required_skills or [])

        candidates = []
        for v in volunteers:
            if not v.available:
                continue
            if ev.day not in (v.available_days or [1, 2]):
                continue
            if start < v.shift_start_slot or end > v.shift_end_slot:
                continue
            if any(d == ev.day and not (end <= s or start >= e) for d, s, e in busy[v.id]):
                continue
            # Check max hours per day
            used_slots_today = sum(e - s for d, s, e in busy[v.id] if d == ev.day)
            if (used_slots_today + ev.duration_slots) * 0.5 > v.max_hours_per_day:
                continue
            skill_match = len(req_skills.intersection(set(v.skills or [])))
            candidates.append((-skill_match, load[v.id], v.id, v))

        candidates.sort(key=lambda x: (x[0], x[1], x[2]))
        chosen = candidates[: ev.min_volunteers]
        for _, _, vid, vol in chosen:
            matched = [s for s in (vol.skills or []) if s in req_skills]
            role = matched[0] if matched else ((vol.skills or ["General Support"])[0])
            db.add(EventVolunteer(event_id=ev.id, volunteer_id=vid, assigned_role=role))
            busy[vid].append((ev.day, start, end))
            load[vid] += ev.duration_slots


def seed_database(db: Session, force: bool = False) -> None:
    """Seed the database if empty (or wipe and reseed if force=True)."""
    if force:
        db.query(AlertItem).delete()
        db.query(ChangeLog).delete()
        db.query(CrisisSnapshot).delete()
        db.query(EventVolunteer).delete()
        db.query(Event).delete()
        db.query(Sponsor).delete()
        db.query(Volunteer).delete()
        db.query(Speaker).delete()
        db.query(Venue).delete()
        db.query(FestivalConfig).delete()
        db.commit()

    if db.query(FestivalConfig).first() is not None:
        return

    config = FestivalConfig(
        id=1,
        name="Aarohan '26",
        tagline="Annual Inter-College Tech & Cultural Festival",
        institution="National Institute of Engineering & Design",
        total_attendees=5000,
        duration_days=2,
        day_labels=["Day 1 · Sat, Nov 14", "Day 2 · Sun, Nov 15"],
        slot_minutes=30,
        day_start_hour=9,
        day_end_hour=21,
        initial_budget=500000,
        current_budget=500000,
        college_grant=150000,
        simulation_state="baseline",
        active_crisis_count=0,
        last_solver_status="OPTIMAL",
        last_solver_runtime_ms=0,
    )
    db.add(config)

    for v in VENUES_DATA:
        db.add(Venue(**v))

    for s in SPEAKERS_DATA:
        db.add(Speaker(**s))

    for sp in SPONSORS_DATA:
        db.add(Sponsor(**sp))

    for vol in _build_volunteers():
        db.add(Volunteer(**vol))

    db.flush()

    for ev_data in EVENTS_DATA:
        priority = ev_data["priority"]
        ev = Event(
            id=ev_data["id"],
            name=ev_data["name"],
            category=ev_data["category"],
            description=ev_data["description"],
            priority=priority,
            priority_score=PRIORITY_SCORES[priority],
            status=ev_data["status"],
            day=ev_data["day"],
            start_slot=ev_data["start_slot"],
            duration_slots=ev_data["duration_slots"],
            attendee_count=ev_data["attendee_count"],
            required_skills=ev_data["required_skills"],
            allowed_venue_types=ev_data["allowed_venue_types"],
            min_volunteers=ev_data["min_volunteers"],
            event_cost=ev_data["event_cost"],
            speaker_id=ev_data["speaker_id"],
            dependency_event_id=ev_data["dependency_event_id"],
            allowed_days=[1, 2],
            earliest_start_slot=0,
            latest_end_slot=24,
            assigned_venue_id=ev_data["assigned_venue_id"],
            is_locked=ev_data.get("is_locked", False),
            is_demo_target=ev_data.get("is_demo_target", False),
            delay_slots=0,
            original_venue_id=ev_data["assigned_venue_id"],
            original_day=ev_data["day"],
            original_start_slot=ev_data["start_slot"],
            original_status=ev_data["status"],
            decision_reason=ev_data.get(
                "decision_reason",
                "Initial baseline schedule verified conflict-free by CP-SAT.",
            ),
        )
        db.add(ev)

    db.flush()
    assign_initial_volunteers(db)

    # Seed helpful baseline operational alerts
    db.add_all(
        [
            AlertItem(
                severity="info",
                title="Morning block completed",
                message="5 opening events on Day 1 are marked complete and locked against rescheduling.",
                entity_type="festival",
                entity_id="DAY-1",
            ),
            AlertItem(
                severity="warning",
                title="Innovation Hall load notice",
                message="EVT-11 (Applied AI & Systems Workshop) requires 200 seats. Only Innovation Hall (240), Lecture Theatre B (220), Main Auditorium (600), and Amphitheatre (800) meet capacity.",
                entity_type="event",
                entity_id="EVT-11",
            ),
            AlertItem(
                severity="info",
                title="Budget headroom tight",
                message="Baseline planned expenditure leaves modest reserve under ₹5,00,000. A sponsor withdrawal or budget cut will trigger automated reprioritization.",
                entity_type="budget",
                entity_id="BUDGET",
            ),
        ]
    )

    db.commit()
