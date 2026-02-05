"""
Pryzma State Reporting Engine - DBHDS Business Rules Validation
Implements 70+ validation rules from CSB Data Business Rules V2.1

Version: 2.1 (Updated per CSB Data Business Rules V2.1.xlsx - 20260202)
Changes from V1.7:
  - Added ZBB segment validation (Preadmission Screening)
  - Rule #54 REMOVED: Modifier field no longer validated against lookup
  - Rule #70: Patient Class warning (already implemented)
  - Rule #71: Diagnosis Type fatal (already implemented)
  - Updated lookup references for 97A values
"""

import json
import re
from datetime import date, datetime
from pathlib import Path
from typing import List, Optional, Dict, Any, Callable
from models import (
    ADTMessage, Patient, PatientVisit, Diagnosis, Procedure, Insurance, ZAASegment,
    ZBBSegment, ValidationError, ErrorSeverity, MessageType
)


class DBHDSRulesEngine:
    """
    DBHDS Business Rules Validation Engine
    Validates ADT messages against 70+ DBHDS rules before submission
    """

    def __init__(self, lookups_path: Optional[str] = None):
        """Load lookup tables for validation"""
        if lookups_path is None:
            lookups_path = Path(__file__).parent.parent / "data" / "lookups" / "dbhds_lookups.json"

        with open(lookups_path, 'r') as f:
            self.lookups = json.load(f)

        # Remove metadata key
        self.lookups.pop('_meta', None)

    def validate(self, message: ADTMessage) -> List[ValidationError]:
        """
        Run all validation rules against an ADT message.
        Returns list of validation errors (fatal and warning).
        """
        errors: List[ValidationError] = []

        # MSH validations
        errors.extend(self._validate_msh(message))

        # EVN validations
        errors.extend(self._validate_evn(message))

        # PID validations (Patient)
        if message.patient:
            errors.extend(self._validate_pid(message.patient, message.message_type))

        # PV1 validations (Visit)
        if message.visit:
            errors.extend(self._validate_pv1(message.visit, message.message_type, message))

        # DG1 validations (Diagnoses)
        for dx in message.diagnoses:
            errors.extend(self._validate_dg1(dx, message))

        # PR1 validations (Procedures)
        for proc in message.procedures:
            errors.extend(self._validate_pr1(proc))

        # IN1 validations (Insurance)
        for ins in message.insurances:
            errors.extend(self._validate_in1(ins))

        # ZAA validations (Custom segment)
        if message.zaa:
            errors.extend(self._validate_zaa(message.zaa, message))

        # ZBB validations (Preadmission Screening - NEW in V2.1)
        if message.zbb:
            errors.extend(self._validate_zbb(message.zbb, message))

        # Store errors in message
        message.errors = errors
        return errors

    # =========================================================================
    # MSH Segment Validations
    # =========================================================================

    def _validate_msh(self, message: ADTMessage) -> List[ValidationError]:
        """MSH segment validation rules"""
        errors = []

        # Rule: Agency code must match lookup table
        if not self._in_lookup('lkpAgency', message.agency_code):
            errors.append(ValidationError(
                rule_id="MSH_0401",
                field="MSH.4.1",
                segment="MSH",
                severity=ErrorSeverity.FATAL,
                message="Agency code must match a value in lookup table lkpAgency",
                value=message.agency_code
            ))

        return errors

    # =========================================================================
    # EVN Segment Validations
    # =========================================================================

    def _validate_evn(self, message: ADTMessage) -> List[ValidationError]:
        """EVN segment validation rules"""
        errors = []

        # Rule: Recorded datetime required
        if not message.recorded_datetime:
            errors.append(ValidationError(
                rule_id="EVN_0201",
                field="EVN.2.1",
                segment="EVN",
                severity=ErrorSeverity.FATAL,
                message="Recorded Date/Time is required",
                value=None
            ))

        # Rule: Operator ID required
        if not message.operator_id:
            errors.append(ValidationError(
                rule_id="EVN_0501",
                field="EVN.5.1",
                segment="EVN",
                severity=ErrorSeverity.FATAL,
                message="Operator ID is required",
                value=None
            ))

        return errors

    # =========================================================================
    # PID Segment Validations (Patient Demographics)
    # =========================================================================

    def _validate_pid(self, patient: Patient, msg_type: MessageType) -> List[ValidationError]:
        """PID segment validation rules"""
        errors = []
        is_required = msg_type in [MessageType.A01, MessageType.A03]

        # Rule: Consumer ID required, max 10 chars
        if not patient.consumer_id:
            errors.append(ValidationError(
                rule_id="PID_0201",
                field="PID.2.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Consumer ID is required",
                value=None
            ))
        elif len(patient.consumer_id) > 10:
            errors.append(ValidationError(
                rule_id="PID_0202",
                field="PID.2.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Consumer ID must be 10 or fewer alphanumeric characters",
                value=patient.consumer_id
            ))

        # Rule: First Name required, 1-50 chars, valid characters
        if not patient.first_name:
            errors.append(ValidationError(
                rule_id="PID_0501",
                field="PID.5.2",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Consumer First Name is required",
                value=None
            ))
        elif not self._is_valid_name(patient.first_name):
            errors.append(ValidationError(
                rule_id="PID_0501",
                field="PID.5.2",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Consumer First Name contains invalid characters or length is not between 1 and 50",
                value=patient.first_name
            ))

        # Rule: Last Name required, 1-50 chars, valid characters
        if not patient.last_name:
            errors.append(ValidationError(
                rule_id="PID_0502",
                field="PID.5.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Consumer Last Name is required",
                value=None
            ))
        elif not self._is_valid_name(patient.last_name):
            errors.append(ValidationError(
                rule_id="PID_0502",
                field="PID.5.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Consumer Last Name contains invalid characters or length is not between 1 and 50",
                value=patient.last_name
            ))

        # Rule: SSN validation (if provided)
        if patient.ssn:
            ssn_errors = self._validate_ssn(patient.ssn)
            errors.extend(ssn_errors)

        # Rule: Date of Birth validation
        if patient.date_of_birth:
            if patient.date_of_birth > date.today():
                errors.append(ValidationError(
                    rule_id="PID_0702",
                    field="PID.7.1",
                    segment="PID",
                    severity=ErrorSeverity.FATAL,
                    message="Date of Birth must be less than submission date",
                    value=str(patient.date_of_birth)
                ))

        # Rule: Gender Code must be in lookup (required for A01/A03)
        if is_required and not patient.gender_code:
            errors.append(ValidationError(
                rule_id="PID_0801",
                field="PID.8.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Gender Code is required",
                value=None
            ))
        elif patient.gender_code and not self._in_lookup('lkpGender', patient.gender_code):
            errors.append(ValidationError(
                rule_id="PID_0801",
                field="PID.8.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Gender Code must match a value in lookup table lkpGender",
                value=patient.gender_code
            ))

        # Rule: Race Code must be in lookup (required for A01/A03)
        if is_required and not patient.race_code:
            errors.append(ValidationError(
                rule_id="PID_1001",
                field="PID.10.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Race Code is required",
                value=None
            ))
        elif patient.race_code and not self._in_lookup('lkpRace', patient.race_code):
            errors.append(ValidationError(
                rule_id="PID_1001",
                field="PID.10.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Race Code must match a value in lookup table lkpRace",
                value=patient.race_code
            ))

        # Rule: Hispanic Origin must be in lookup (required for A01/A03)
        if is_required and not patient.hispanic_origin_code:
            errors.append(ValidationError(
                rule_id="PID_2201",
                field="PID.22.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Hispanic Origin Code is required",
                value=None
            ))
        elif patient.hispanic_origin_code and not self._in_lookup('lkpHispanic', patient.hispanic_origin_code):
            errors.append(ValidationError(
                rule_id="PID_2201",
                field="PID.22.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Hispanic Origin Code must match a value in lookup table lkpHispanic",
                value=patient.hispanic_origin_code
            ))

        # Rule: Military Status must be in lookup (required for A01/A03)
        if is_required and not patient.military_status:
            errors.append(ValidationError(
                rule_id="PID_2701",
                field="PID.27.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Military Status is required",
                value=None
            ))
        elif patient.military_status and not self._in_lookup('lkpMilitaryStatus', patient.military_status):
            errors.append(ValidationError(
                rule_id="PID_2701",
                field="PID.27.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="Military Status must match a value in lookup table lkpMilitaryStatus",
                value=patient.military_status
            ))

        # Rule: Phone number validation (warning)
        if patient.phone:
            phone_errors = self._validate_phone(patient.phone)
            errors.extend(phone_errors)

        # Rule: State must be valid if provided
        if patient.state and patient.state not in ['Non-US', ''] and not self._in_lookup('lkpState', patient.state):
            errors.append(ValidationError(
                rule_id="PID_1102",
                field="PID.11.4",
                segment="PID",
                severity=ErrorSeverity.WARNING,
                message="State must be a valid state code, Non-US, or null",
                value=patient.state
            ))

        # Rule: ZIP must be 5 digits if provided
        if patient.zip_code and not re.match(r'^\d{5}$', patient.zip_code):
            errors.append(ValidationError(
                rule_id="PID_1103",
                field="PID.11.5",
                segment="PID",
                severity=ErrorSeverity.WARNING,
                message="ZIP is optional field, if entered should be 5 digits",
                value=patient.zip_code
            ))

        return errors

    def _validate_ssn(self, ssn: str) -> List[ValidationError]:
        """SSN validation rules"""
        errors = []

        # Rule: Must be exactly 9 digits
        if not re.match(r'^\d{9}$', ssn):
            errors.append(ValidationError(
                rule_id="PID_1901",
                field="PID.19.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="SSN must contain exactly 9 digits",
                value=ssn
            ))
            return errors  # Can't validate further if format is wrong

        # Rule: Cannot start with 000, 666, or 900-999
        if ssn.startswith('000') or ssn.startswith('666') or ssn[:3] >= '900':
            errors.append(ValidationError(
                rule_id="PID_1903",
                field="PID.19.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="SSN cannot start with 000, 666, or 900-999",
                value=ssn
            ))

        # Rule: Cannot have 00 in 4th-5th position or last 4 positions all 0
        if ssn[3:5] == '00' or ssn[5:] == '0000':
            errors.append(ValidationError(
                rule_id="PID_1904",
                field="PID.19.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="SSN cannot have 00s in 4th and 5th position or in the last 4 positions",
                value=ssn
            ))

        # Rule: Cannot be all 0s, all 9s, or 123456789
        if ssn in ['000000000', '999999999', '123456789']:
            errors.append(ValidationError(
                rule_id="PID_1905",
                field="PID.19.1",
                segment="PID",
                severity=ErrorSeverity.FATAL,
                message="SSN cannot be '000000000', '999999999', or '123456789'",
                value=ssn
            ))

        return errors

    def _validate_phone(self, phone: str) -> List[ValidationError]:
        """Phone number validation rules (warnings)"""
        errors = []
        digits = re.sub(r'\D', '', phone)

        # Rule: Cannot be all 0s, all 9s, or 1234567890
        if digits in ['0000000000', '9999999999', '1234567890']:
            errors.append(ValidationError(
                rule_id="PID_1301",
                field="PID.13.1",
                segment="PID",
                severity=ErrorSeverity.WARNING,
                message="Phone number cannot be all 0s, 9s, or 1234567890",
                value=phone
            ))

        # Rule: Should be valid 10-digit number
        if len(digits) != 10:
            errors.append(ValidationError(
                rule_id="PID_1304",
                field="PID.13.1",
                segment="PID",
                severity=ErrorSeverity.WARNING,
                message="Phone number should be valid 10 digit number",
                value=phone
            ))

        return errors

    # =========================================================================
    # PV1 Segment Validations (Patient Visit)
    # =========================================================================

    def _validate_pv1(self, visit: PatientVisit, msg_type: MessageType, message: ADTMessage) -> List[ValidationError]:
        """PV1 segment validation rules"""
        errors = []

        # Rule: Patient Class must be valid
        if visit.patient_class not in ['E', 'O', 'I', 'P', 'N']:
            errors.append(ValidationError(
                rule_id="PV1_0201",
                field="PV1.2.1",
                segment="PV1",
                severity=ErrorSeverity.WARNING,
                message="Patient Class must be E, O, I, P, or N",
                value=visit.patient_class
            ))

        # Rule: Referral Source must be in lookup
        if visit.referral_source_code and not self._in_lookup('lkpReferral', visit.referral_source_code):
            errors.append(ValidationError(
                rule_id="PV1_1801",
                field="PV1.18.1",
                segment="PV1",
                severity=ErrorSeverity.FATAL,
                message="Referral Source must match a value in lookup table lkpReferral",
                value=visit.referral_source_code
            ))

        # Rule: Visit Number required
        if not visit.visit_number:
            errors.append(ValidationError(
                rule_id="PV1_1901",
                field="PV1.19.1",
                segment="PV1",
                severity=ErrorSeverity.FATAL,
                message="Visit Number (Enrollment ID) is required",
                value=None
            ))

        # Rule: Admission Date cannot be in future
        if visit.admission_date and message.recorded_datetime:
            if visit.admission_date > message.recorded_datetime.date():
                errors.append(ValidationError(
                    rule_id="PV1_4401",
                    field="PV1.44.1",
                    segment="PV1",
                    severity=ErrorSeverity.FATAL,
                    message="Admission Date must be <= Recorded Date (cannot be future date)",
                    value=str(visit.admission_date)
                ))

        # Rule: Discharge Date required for A03
        if msg_type == MessageType.A03:
            if not visit.discharge_date:
                errors.append(ValidationError(
                    rule_id="PV1_4501",
                    field="PV1.45.1",
                    segment="PV1",
                    severity=ErrorSeverity.FATAL,
                    message="Discharge Date is required for A03 messages",
                    value=None
                ))
            elif message.recorded_datetime and visit.discharge_date > message.recorded_datetime.date():
                errors.append(ValidationError(
                    rule_id="PV1_4501",
                    field="PV1.45.1",
                    segment="PV1",
                    severity=ErrorSeverity.FATAL,
                    message="Discharge Date must be <= Recorded Date (cannot be future date)",
                    value=str(visit.discharge_date)
                ))

            # Rule: Discharge Status required for A03
            if not visit.discharge_status:
                errors.append(ValidationError(
                    rule_id="PV1_3601",
                    field="PV1.36.1",
                    segment="PV1",
                    severity=ErrorSeverity.FATAL,
                    message="Discharge Status is required for A03 messages",
                    value=None
                ))
            elif not self._in_lookup('lkpDischargeStatus', visit.discharge_status):
                errors.append(ValidationError(
                    rule_id="PV1_3601",
                    field="PV1.36.1",
                    segment="PV1",
                    severity=ErrorSeverity.FATAL,
                    message="Discharge Status must match a value in lookup table lkpDischargeStatus",
                    value=visit.discharge_status
                ))

        return errors

    # =========================================================================
    # DG1 Segment Validations (Diagnosis)
    # =========================================================================

    def _validate_dg1(self, dx: Diagnosis, message: ADTMessage) -> List[ValidationError]:
        """DG1 segment validation rules"""
        errors = []

        # Rule: Diagnosis code required (ICD-10 format)
        if not dx.diagnosis_code:
            errors.append(ValidationError(
                rule_id="DG1_0301",
                field="DG1.3.1",
                segment="DG1",
                severity=ErrorSeverity.FATAL,
                message="Diagnosis Code is required",
                value=None
            ))

        # Rule: Diagnosis Type must be A, F, W, or D
        if dx.diagnosis_type not in ['A', 'F', 'W', 'D']:
            errors.append(ValidationError(
                rule_id="DG1_0601",
                field="DG1.6.1",
                segment="DG1",
                severity=ErrorSeverity.FATAL,
                message="Diagnosis Type must be A (Admitting), F (Final), W (Working), or D (Entered in Error)",
                value=dx.diagnosis_type
            ))

        return errors

    # =========================================================================
    # PR1 Segment Validations (Procedures)
    # =========================================================================

    def _validate_pr1(self, proc: Procedure) -> List[ValidationError]:
        """PR1 segment validation rules"""
        errors = []

        # Rule: Procedure code required
        if not proc.procedure_code:
            errors.append(ValidationError(
                rule_id="PR1_0301",
                field="PR1.3.1",
                segment="PR1",
                severity=ErrorSeverity.FATAL,
                message="Procedure Code is required",
                value=None
            ))

        # Rule: Coding system must be CPT-4, HCPCS, or NSC
        if proc.coding_system not in ['CPT-4', 'HCPCS', 'NSC']:
            errors.append(ValidationError(
                rule_id="PR1_0303",
                field="PR1.3.3",
                segment="PR1",
                severity=ErrorSeverity.FATAL,
                message="Coding System must be CPT-4, HCPCS, or NSC",
                value=proc.coding_system
            ))

        # Rule: Service Modality must be in lookup (warning)
        if proc.service_modality and not self._in_lookup('lkpServiceMod', proc.service_modality):
            errors.append(ValidationError(
                rule_id="PR1_0601",
                field="PR1.6.1",
                segment="PR1",
                severity=ErrorSeverity.WARNING,
                message="Service Modality must match a value in lookup table lkpServiceMod",
                value=proc.service_modality
            ))

        # Rule: Action Code must be A, D, U, or X
        if proc.action_code not in ['A', 'D', 'U', 'X']:
            errors.append(ValidationError(
                rule_id="PR1_2001",
                field="PR1.20.1",
                segment="PR1",
                severity=ErrorSeverity.WARNING,
                message="Procedure Action Code must be A (Add), D (Delete), U (Update), or X (No Change)",
                value=proc.action_code
            ))

        # Rule: Service Location must be in lookup
        if proc.service_location and not self._in_lookup('lkpServiceLocation', proc.service_location):
            errors.append(ValidationError(
                rule_id="PR1_2301",
                field="PR1.23.1",
                segment="PR1",
                severity=ErrorSeverity.WARNING,
                message="Service Location must match a value in lookup table lkpServiceLocation",
                value=proc.service_location
            ))

        return errors

    # =========================================================================
    # IN1 Segment Validations (Insurance)
    # =========================================================================

    def _validate_in1(self, ins: Insurance) -> List[ValidationError]:
        """IN1 segment validation rules"""
        errors = []

        # Rule: Plan ID required
        if not ins.plan_id:
            errors.append(ValidationError(
                rule_id="IN1_0201",
                field="IN1.2.1",
                segment="IN1",
                severity=ErrorSeverity.FATAL,
                message="Insurance Plan ID is required",
                value=None
            ))

        # Rule: Company ID required
        if not ins.company_id:
            errors.append(ValidationError(
                rule_id="IN1_0301",
                field="IN1.3.1",
                segment="IN1",
                severity=ErrorSeverity.FATAL,
                message="Insurance Company ID is required",
                value=None
            ))

        # Rule: Insurance Type must be in lookup
        if ins.insurance_type and not self._in_lookup('lkpInsuranceType', ins.insurance_type):
            errors.append(ValidationError(
                rule_id="IN1_1501",
                field="IN1.15.1",
                segment="IN1",
                severity=ErrorSeverity.WARNING,
                message="Insurance Type must match a value in lookup table lkpInsuranceType",
                value=ins.insurance_type
            ))

        # Rule: Medicaid Number must be 12 digits if provided
        if ins.medicaid_number:
            if not re.match(r'^[A-Za-z0-9]{12}$', ins.medicaid_number):
                errors.append(ValidationError(
                    rule_id="IN1_3602",
                    field="IN1.36.1",
                    segment="IN1",
                    severity=ErrorSeverity.WARNING,
                    message="Medicaid number must be length of 12 alphanumeric characters",
                    value=ins.medicaid_number
                ))

        return errors

    # =========================================================================
    # ZAA Segment Validations (Custom DBHDS Segment)
    # =========================================================================

    def _validate_zaa(self, zaa: ZAASegment, message: ADTMessage) -> List[ValidationError]:
        """ZAA custom segment validation rules"""
        errors = []
        is_required = message.message_type in [MessageType.A01, MessageType.A03]

        # Rule: Type of Residence (required for A01/A03)
        if is_required:
            if not zaa.type_of_residence:
                errors.append(ValidationError(
                    rule_id="ZAA_0101",
                    field="ZAA.1",
                    segment="ZAA",
                    severity=ErrorSeverity.FATAL,
                    message="Type of Residence is required",
                    value=None
                ))
            elif not self._in_lookup('lkpTypeOfResidence', zaa.type_of_residence):
                errors.append(ValidationError(
                    rule_id="ZAA_0101",
                    field="ZAA.1",
                    segment="ZAA",
                    severity=ErrorSeverity.FATAL,
                    message="Type of Residence must match a value in lookup table",
                    value=zaa.type_of_residence
                ))

        # Rule: School Attendance (required for A01/A03)
        if is_required and zaa.school_attendance:
            if not self._in_lookup('lkpSchoolAttendance', zaa.school_attendance):
                errors.append(ValidationError(
                    rule_id="ZAA_0201",
                    field="ZAA.2",
                    segment="ZAA",
                    severity=ErrorSeverity.FATAL,
                    message="School Attendance must match a value in lookup table",
                    value=zaa.school_attendance
                ))

        # Rule: Education Level validation
        if zaa.education_level and not self._in_lookup('lkpEducation', zaa.education_level):
            errors.append(ValidationError(
                rule_id="ZAA_0301",
                field="ZAA.3",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message="Education Level must match a value in lookup table",
                value=zaa.education_level
            ))

        # Rule: Employment Status validation
        if zaa.employment_status and not self._in_lookup('lkpEmployment', zaa.employment_status):
            errors.append(ValidationError(
                rule_id="ZAA_0401",
                field="ZAA.4",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message="Employment Status must match a value in lookup table",
                value=zaa.employment_status
            ))

        # Rule: Prior Episodes validation
        if zaa.prior_episodes and not self._in_lookup('lkpPriorEpisodes', zaa.prior_episodes):
            errors.append(ValidationError(
                rule_id="ZAA_0501",
                field="ZAA.5",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message="Number of Prior Episodes must match a value in lookup table",
                value=zaa.prior_episodes
            ))

        # Substance use validations (Primary)
        errors.extend(self._validate_substance_fields(
            zaa.drug_type_primary, zaa.method_primary,
            zaa.frequency_primary, zaa.age_first_use_primary,
            "Primary", 6
        ))

        # Substance use validations (Secondary)
        errors.extend(self._validate_substance_fields(
            zaa.drug_type_secondary, zaa.method_secondary,
            zaa.frequency_secondary, zaa.age_first_use_secondary,
            "Secondary", 10
        ))

        # Substance use validations (Tertiary)
        errors.extend(self._validate_substance_fields(
            zaa.drug_type_tertiary, zaa.method_tertiary,
            zaa.frequency_tertiary, zaa.age_first_use_tertiary,
            "Tertiary", 14
        ))

        # Rule: Pregnant Status validation
        if zaa.pregnant_status:
            if not self._in_lookup('lkpYESNO', zaa.pregnant_status):
                errors.append(ValidationError(
                    rule_id="ZAA_2701",
                    field="ZAA.27",
                    segment="ZAA",
                    severity=ErrorSeverity.FATAL,
                    message="Pregnant Status must match a value in lookup table lkpYESNO",
                    value=zaa.pregnant_status
                ))
            # Cross-field validation: Male cannot be pregnant
            if zaa.pregnant_status == '01A' and message.patient and message.patient.gender_code == '01A':
                errors.append(ValidationError(
                    rule_id="ZAA_2702",
                    field="ZAA.27",
                    segment="ZAA",
                    severity=ErrorSeverity.FATAL,
                    message="Gender code must be '02A' (Female) if Pregnant Status is '01A' (Yes)",
                    value=zaa.pregnant_status
                ))

        # Rule: Gender Identity validation
        if zaa.gender_identity and not self._in_lookup('lkpGenderIdentity', zaa.gender_identity):
            errors.append(ValidationError(
                rule_id="ZAA_2801",
                field="ZAA.28",
                segment="ZAA",
                severity=ErrorSeverity.WARNING,
                message="Gender Identity must match a value in lookup table",
                value=zaa.gender_identity
            ))

        # Rule: SMI/SED Status validation
        if zaa.smi_sed_status and not self._in_lookup('lkpSMISED', zaa.smi_sed_status):
            errors.append(ValidationError(
                rule_id="ZAA_2901",
                field="ZAA.29",
                segment="ZAA",
                severity=ErrorSeverity.WARNING,
                message="SMI/SED Status must match a value in lookup table",
                value=zaa.smi_sed_status
            ))

        return errors

    # =========================================================================
    # ZBB Segment Validations (Preadmission Screening - NEW in V2.1)
    # =========================================================================

    def _validate_zbb(self, zbb: ZBBSegment, message: ADTMessage) -> List[ValidationError]:
        """
        ZBB custom segment validation rules - NEW in V2.1

        Document Reference: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1
        Section: "ZBB - Custom Segment Fields - Preadmission Screening data"
        """
        errors = []

        # Rule: Screening Date validation
        if zbb.screening_date:
            if zbb.screening_date > date.today():
                errors.append(ValidationError(
                    rule_id="ZBB_0101",
                    field="ZBB.1",
                    segment="ZBB",
                    severity=ErrorSeverity.WARNING,
                    message="Screening Date should not be in the future",
                    value=str(zbb.screening_date)
                ))

        # Rule: Primary Screening Result must be in lookup
        if zbb.primary_result and not self._in_lookup('lkpYESNO', zbb.primary_result):
            errors.append(ValidationError(
                rule_id="ZBB_0301",
                field="ZBB.3",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Primary Screening Result must match a value in lookup table lkpYESNO",
                value=zbb.primary_result
            ))

        # Rule: Secondary Screening Result must be in lookup
        if zbb.secondary_result and not self._in_lookup('lkpYESNO', zbb.secondary_result):
            errors.append(ValidationError(
                rule_id="ZBB_0401",
                field="ZBB.4",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Secondary Screening Result must match a value in lookup table lkpYESNO",
                value=zbb.secondary_result
            ))

        # Rule: Mental Health Screening must be in lookup
        if zbb.mental_health_screening and not self._in_lookup('lkpYESNO', zbb.mental_health_screening):
            errors.append(ValidationError(
                rule_id="ZBB_0501",
                field="ZBB.5",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Mental Health Screening must match a value in lookup table lkpYESNO",
                value=zbb.mental_health_screening
            ))

        # Rule: Substance Use Screening must be in lookup
        if zbb.substance_use_screening and not self._in_lookup('lkpYESNO', zbb.substance_use_screening):
            errors.append(ValidationError(
                rule_id="ZBB_0601",
                field="ZBB.6",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Substance Use Screening must match a value in lookup table lkpYESNO",
                value=zbb.substance_use_screening
            ))

        # Rule: DD Screening must be in lookup
        if zbb.dd_screening and not self._in_lookup('lkpYESNO', zbb.dd_screening):
            errors.append(ValidationError(
                rule_id="ZBB_0701",
                field="ZBB.7",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Developmental Disability Screening must match a value in lookup table lkpYESNO",
                value=zbb.dd_screening
            ))

        # Rule: Crisis Screening must be in lookup
        if zbb.crisis_screening and not self._in_lookup('lkpYESNO', zbb.crisis_screening):
            errors.append(ValidationError(
                rule_id="ZBB_0801",
                field="ZBB.8",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Crisis Screening must match a value in lookup table lkpYESNO",
                value=zbb.crisis_screening
            ))

        # Rule: Screening Status must be valid
        if zbb.screening_status and zbb.screening_status not in ['P', 'C']:
            errors.append(ValidationError(
                rule_id="ZBB_1301",
                field="ZBB.13",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Screening Status must be P (Pending) or C (Complete)",
                value=zbb.screening_status
            ))

        # Rule: Disposition must be valid
        if zbb.disposition and zbb.disposition not in ['D', 'A', 'R']:
            errors.append(ValidationError(
                rule_id="ZBB_1601",
                field="ZBB.16",
                segment="ZBB",
                severity=ErrorSeverity.WARNING,
                message="Disposition must be D (Discharged), A (Admitted), or R (Referred)",
                value=zbb.disposition
            ))

        return errors

    def _validate_substance_fields(
        self, drug_type: Optional[str], method: Optional[str],
        frequency: Optional[str], age_first: Optional[str],
        label: str, base_field: int
    ) -> List[ValidationError]:
        """Validate substance use field groups"""
        errors = []

        # Drug Type
        if drug_type and not self._in_lookup('lkpTypeOfDrug', drug_type):
            errors.append(ValidationError(
                rule_id=f"ZAA_{base_field:02d}01",
                field=f"ZAA.{base_field}",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message=f"Type of Drug ({label}) must match a value in lookup table",
                value=drug_type
            ))

        # Method of Use
        if method and not self._in_lookup('lkpMethodOfUse', method):
            errors.append(ValidationError(
                rule_id=f"ZAA_{base_field+1:02d}01",
                field=f"ZAA.{base_field+1}",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message=f"Method of Use ({label}) must match a value in lookup table",
                value=method
            ))

        # Frequency of Use
        if frequency and not self._in_lookup('lkpFrequencyOfUse', frequency):
            errors.append(ValidationError(
                rule_id=f"ZAA_{base_field+2:02d}01",
                field=f"ZAA.{base_field+2}",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message=f"Frequency of Use ({label}) must match a value in lookup table",
                value=frequency
            ))

        # Age at First Use
        if age_first and not self._in_lookup('lkpAgeAtFirstUse', age_first):
            errors.append(ValidationError(
                rule_id=f"ZAA_{base_field+3:02d}01",
                field=f"ZAA.{base_field+3}",
                segment="ZAA",
                severity=ErrorSeverity.FATAL,
                message=f"Age at First Use ({label}) must match a value in lookup table",
                value=age_first
            ))

        return errors

    # =========================================================================
    # Helper Methods
    # =========================================================================

    def _in_lookup(self, lookup_name: str, value: Optional[str]) -> bool:
        """Check if value exists in lookup table"""
        if value is None:
            return False
        lookup = self.lookups.get(lookup_name, {})
        return value in lookup

    def _is_valid_name(self, name: str) -> bool:
        """Validate name field - alphabetic + common symbols, 1-50 chars"""
        if not name or len(name) < 1 or len(name) > 50:
            return False
        # Allow letters, spaces, hyphens, apostrophes, periods
        return bool(re.match(r"^[A-Za-z\s\-'.]+$", name))


# =========================================================================
# Convenience function
# =========================================================================

def validate_message(message: ADTMessage, lookups_path: Optional[str] = None) -> List[ValidationError]:
    """Convenience function to validate an ADT message"""
    engine = DBHDSRulesEngine(lookups_path)
    return engine.validate(message)
