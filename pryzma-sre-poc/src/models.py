"""
Pryzma State Reporting Engine - Data Models
Defines the data structures expected from NextGen EHR extract.
These map to HL7 v2.8 ADT message segments for DBHDS submission.

Version: 2.1 (Updated per DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1-20260202)
Changes from V1.7:
  - Added ZBBSegment for Preadmission Screening data
  - Updated field documentation references
"""

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Optional, List
from enum import Enum


class MessageType(Enum):
    """HL7 ADT Message Types supported by DBHDS"""
    A01 = "ADT^A01"  # Admit/Visit Notification
    A03 = "ADT^A03"  # Discharge/End Visit
    A05 = "ADT^A05"  # Pre-Admit
    A08 = "ADT^A08"  # Update Patient Information


class ErrorSeverity(Enum):
    """DBHDS error classification"""
    FATAL = "Fatal"      # Blocks submission, record rejected
    WARNING = "Warning"  # Flagged but record accepted


@dataclass
class ValidationError:
    """Represents a business rule validation error"""
    rule_id: str
    field: str
    segment: str
    severity: ErrorSeverity
    message: str
    value: Optional[str] = None


@dataclass
class Patient:
    """
    Patient demographics - maps to PID segment
    Source: NextGen patient/demographics tables
    """
    # Required fields
    consumer_id: str                    # PID.2 - CSB local patient ID
    last_name: str                      # PID.5.1
    first_name: str                     # PID.5.2

    # Required for A01/A03, optional for A05/A08
    date_of_birth: Optional[date] = None           # PID.7
    gender_code: Optional[str] = None              # PID.8 - lkpGender
    race_code: Optional[str] = None                # PID.10 - lkpRace
    hispanic_origin_code: Optional[str] = None     # PID.22 - lkpHispanic
    military_status: Optional[str] = None          # PID.27 - lkpMilitaryStatus

    # Optional fields
    ssn: Optional[str] = None                      # PID.19
    street_address: Optional[str] = None           # PID.11.1
    city: Optional[str] = None                     # PID.11.3
    state: Optional[str] = None                    # PID.11.4
    zip_code: Optional[str] = None                 # PID.11.5
    county_fips: Optional[str] = None              # PID.11.9 - lkpFIPS
    phone: Optional[str] = None                    # PID.13.1
    email: Optional[str] = None                    # PID.13.4
    middle_name: Optional[str] = None              # PID.5.3


@dataclass
class PatientVisit:
    """
    Patient visit/enrollment info - maps to PV1 segment
    Source: NextGen episode/enrollment tables
    """
    # Required fields
    visit_number: str                              # PV1.19 - Enrollment ID
    patient_class: str = "O"                       # PV1.2 - E/O/I/P/N
    referral_source_code: Optional[str] = None    # PV1.18 - lkpReferral
    admission_date: Optional[date] = None          # PV1.44

    # Required for A03, optional otherwise
    discharge_date: Optional[date] = None          # PV1.45
    discharge_status: Optional[str] = None         # PV1.36 - lkpDischargeStatus


@dataclass
class Diagnosis:
    """
    Diagnosis info - maps to DG1 segment (repeatable)
    Source: NextGen diagnosis tables
    """
    set_id: int                                    # DG1.1 - Sequence number
    diagnosis_code: str                            # DG1.3 - ICD-10
    diagnosis_start_date: Optional[date] = None    # DG1.5.1
    diagnosis_end_date: Optional[date] = None      # DG1.5.2
    diagnosis_type: str = "A"                      # DG1.6 - A/F/W/D


@dataclass
class Procedure:
    """
    Procedure/Service info - maps to PR1 segment (repeatable)
    Source: NextGen service/procedure tables
    """
    set_id: int                                    # PR1.1 - Sequence number
    procedure_code: str                            # PR1.3.1 - CPT/HCPCS
    coding_system: str = "CPT-4"                   # PR1.3.3 - CPT-4/HCPCS/NSC
    procedure_datetime: Optional[datetime] = None  # PR1.5
    service_modality: Optional[str] = None         # PR1.6.1 - lkpServiceMod (F2/NF/GT)
    modifiers: Optional[List[str]] = None          # PR1.16 - Up to 3
    procedure_identifier: Optional[str] = None     # PR1.19.1 - Unique ID
    action_code: str = "A"                         # PR1.20 - A/D/U/X
    service_location: Optional[str] = None         # PR1.23.1 - lkpServiceLocation


@dataclass
class Insurance:
    """
    Insurance info - maps to IN1 segment (repeatable)
    Source: NextGen insurance/coverage tables
    """
    set_id: int                                    # IN1.1 - Sequence number
    plan_id: str                                   # IN1.2 - Insurance Plan ID
    company_id: str                                # IN1.3 - Insurance Company ID
    insurance_type: Optional[str] = None           # IN1.15 - lkpInsuranceType
    medicaid_number: Optional[str] = None          # IN1.36


@dataclass
class ZBBSegment:
    """
    Custom ZBB segment - Preadmission Screening data (NEW in V2.1)
    Source: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1

    Document Reference: "ZBB - Custom Segment Fields - Preadmission Screening data"
    Sample: ZBB|20251210|freetext|01A|01A|01A|01A|01A|01A|01A~02A|01A|01A|freetext|P|01A~02A|01A|D|
    """
    # ZBB.1 - Screening Date
    screening_date: Optional[date] = None

    # ZBB.2 - Screening Notes (freetext)
    screening_notes: Optional[str] = None

    # ZBB.3 - Primary Screening Result
    primary_result: Optional[str] = None          # lkpYESNO

    # ZBB.4 - Secondary Screening Result
    secondary_result: Optional[str] = None        # lkpYESNO

    # ZBB.5 - Mental Health Screening
    mental_health_screening: Optional[str] = None # lkpYESNO

    # ZBB.6 - Substance Use Screening
    substance_use_screening: Optional[str] = None # lkpYESNO

    # ZBB.7 - Developmental Disability Screening
    dd_screening: Optional[str] = None            # lkpYESNO

    # ZBB.8 - Crisis Screening
    crisis_screening: Optional[str] = None        # lkpYESNO

    # ZBB.9 - Screening Indicators (repeatable)
    screening_indicators: Optional[List[str]] = None  # lkpYESNO (can have multiple)

    # ZBB.10 - Follow-up Required
    followup_required: Optional[str] = None       # lkpYESNO

    # ZBB.11 - Referral Made
    referral_made: Optional[str] = None           # lkpYESNO

    # ZBB.12 - Additional Notes (freetext)
    additional_notes: Optional[str] = None

    # ZBB.13 - Screening Status (P=Pending, C=Complete)
    screening_status: Optional[str] = None

    # ZBB.14 - Services Recommended (repeatable)
    services_recommended: Optional[List[str]] = None  # lkpYESNO

    # ZBB.15 - Priority Level
    priority_level: Optional[str] = None          # lkpYESNO

    # ZBB.16 - Disposition (D=Discharged, A=Admitted, R=Referred)
    disposition: Optional[str] = None


@dataclass
class ZAASegment:
    """
    Custom ZAA segment - 52 fields for DBHDS-specific data
    Source: NextGen assessments, substance use, behavioral health data
    """
    # Residential/Social
    type_of_residence: Optional[str] = None        # ZAA.1 - lkpTypeOfResidence
    school_attendance: Optional[str] = None        # ZAA.2 - lkpSchoolAttendance
    education_level: Optional[str] = None          # ZAA.3 - lkpEducation
    employment_status: Optional[str] = None        # ZAA.4 - lkpEmployment
    prior_episodes: Optional[str] = None           # ZAA.5 - lkpPriorEpisodes

    # Primary Substance
    drug_type_primary: Optional[str] = None        # ZAA.6 - lkpTypeOfDrug
    method_primary: Optional[str] = None           # ZAA.7 - lkpMethodOfUse
    frequency_primary: Optional[str] = None        # ZAA.8 - lkpFrequencyOfUse
    age_first_use_primary: Optional[str] = None    # ZAA.9 - lkpAgeAtFirstUse

    # Secondary Substance
    drug_type_secondary: Optional[str] = None      # ZAA.10 - lkpTypeOfDrug
    method_secondary: Optional[str] = None         # ZAA.11 - lkpMethodOfUse
    frequency_secondary: Optional[str] = None      # ZAA.12 - lkpFrequencyOfUse
    age_first_use_secondary: Optional[str] = None  # ZAA.13 - lkpAgeAtFirstUse

    # Tertiary Substance
    drug_type_tertiary: Optional[str] = None       # ZAA.14 - lkpTypeOfDrug
    method_tertiary: Optional[str] = None          # ZAA.15 - lkpMethodOfUse
    frequency_tertiary: Optional[str] = None       # ZAA.16 - lkpFrequencyOfUse
    age_first_use_tertiary: Optional[str] = None   # ZAA.17 - lkpAgeAtFirstUse

    # Additional fields
    system_transaction_type: Optional[str] = None  # ZAA.21 - Add/Change/Delete
    first_available_appointment: Optional[date] = None  # ZAA.24
    independent_living_status: Optional[str] = None     # ZAA.26
    pregnant_status: Optional[str] = None          # ZAA.27 - lkpYESNO
    gender_identity: Optional[str] = None          # ZAA.28 - lkpGenderIdentity
    smi_sed_status: Optional[str] = None           # ZAA.29 - lkpSMISED

    # Assessment dates (12 assessment types)
    assessment_date_1: Optional[date] = None       # ZAA.39+
    assessment_value_1: Optional[str] = None
    # ... (additional assessment fields)


@dataclass
class ADTMessage:
    """
    Complete ADT message structure for DBHDS submission
    Aggregates all segments for HL7 construction
    """
    # Message metadata
    message_type: MessageType
    agency_code: str                               # MSH.4 - lkpAgency (e.g., "27A" for Fairfax)
    ehr_name: str = "NextGen"                      # MSH.3
    message_control_id: Optional[str] = None       # MSH.10 - Auto-generated if not provided

    # Event info (EVN segment)
    recorded_datetime: Optional[datetime] = None   # EVN.2
    operator_id: Optional[str] = None              # EVN.5.1 - Staff ID
    operator_last_name: Optional[str] = None       # EVN.5.2
    operator_first_name: Optional[str] = None      # EVN.5.3
    event_occurred: Optional[datetime] = None      # EVN.6

    # Core segments
    patient: Optional[Patient] = None
    visit: Optional[PatientVisit] = None

    # Optional/repeatable segments
    diagnoses: List[Diagnosis] = field(default_factory=list)
    procedures: List[Procedure] = field(default_factory=list)
    insurances: List[Insurance] = field(default_factory=list)

    # Custom segments
    zaa: Optional[ZAASegment] = None
    zbb: Optional[ZBBSegment] = None  # NEW in V2.1 - Preadmission Screening

    # Validation results
    errors: List[ValidationError] = field(default_factory=list)

    @property
    def has_fatal_errors(self) -> bool:
        """Check if message has any fatal validation errors"""
        return any(e.severity == ErrorSeverity.FATAL for e in self.errors)

    @property
    def has_warnings(self) -> bool:
        """Check if message has any warning validation errors"""
        return any(e.severity == ErrorSeverity.WARNING for e in self.errors)


@dataclass
class BatchFile:
    """
    HL7 Batch file structure with FHS/BHS/BTS/FTS wrappers
    """
    messages: List[ADTMessage] = field(default_factory=list)
    agency_code: str = ""
    batch_id: Optional[str] = None
    created_datetime: Optional[datetime] = None

    @property
    def message_count(self) -> int:
        return len(self.messages)

    @property
    def valid_messages(self) -> List[ADTMessage]:
        return [m for m in self.messages if not m.has_fatal_errors]

    @property
    def rejected_messages(self) -> List[ADTMessage]:
        return [m for m in self.messages if m.has_fatal_errors]
