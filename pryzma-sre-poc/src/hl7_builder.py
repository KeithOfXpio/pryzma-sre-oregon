"""
Pryzma State Reporting Engine - HL7 v2.8 Message Builder
Constructs compliant ADT messages for DBHDS submission
"""

from datetime import datetime, date
from typing import List, Optional
import uuid

from models import (
    ADTMessage, Patient, PatientVisit, Diagnosis, Procedure, Insurance, ZAASegment,
    ZBBSegment, MessageType, BatchFile
)


class HL7Builder:
    """
    Builds HL7 v2.8 ADT messages for DBHDS submission.
    Supports A01, A03, A05, A08 message types.
    """

    FIELD_SEP = "|"
    COMPONENT_SEP = "^"
    REPEAT_SEP = "~"
    ESCAPE_CHAR = "\\"
    SUBCOMPONENT_SEP = "&"
    ENCODING_CHARS = "^~\\&"

    def __init__(self):
        self.segment_terminator = "\r"  # HL7 standard segment terminator

    def build_message(self, message: ADTMessage) -> str:
        """Build complete HL7 ADT message from ADTMessage object"""
        segments = []

        # MSH - Message Header (required)
        segments.append(self._build_msh(message))

        # EVN - Event (required)
        segments.append(self._build_evn(message))

        # PID - Patient Identification (required)
        if message.patient:
            segments.append(self._build_pid(message.patient))

        # PV1 - Patient Visit (required)
        if message.visit:
            segments.append(self._build_pv1(message.visit))

        # DG1 - Diagnosis (optional, repeatable)
        for dx in message.diagnoses:
            segments.append(self._build_dg1(dx))

        # PR1 - Procedures (optional, repeatable)
        for proc in message.procedures:
            segments.append(self._build_pr1(proc))

        # IN1 - Insurance (optional, repeatable)
        for ins in message.insurances:
            segments.append(self._build_in1(ins))

        # ZAA - Custom Segment (required for A01/A03, optional for A05/A08)
        if message.zaa:
            segments.append(self._build_zaa(message.zaa))

        # ZBB - Preadmission Screening (NEW in V2.1, optional)
        if message.zbb:
            segments.append(self._build_zbb(message.zbb))

        return self.segment_terminator.join(segments) + self.segment_terminator

    def build_batch(self, batch: BatchFile) -> str:
        """Build complete batch file with FHS/BHS/BTS/FTS wrappers"""
        lines = []

        # FHS - File Header Segment
        lines.append(self._build_fhs(batch))

        # BHS - Batch Header Segment
        lines.append(self._build_bhs(batch))

        # Individual messages
        for msg in batch.valid_messages:
            lines.append(self.build_message(msg))

        # BTS - Batch Trailer Segment
        lines.append(self._build_bts(batch))

        # FTS - File Trailer Segment
        lines.append(self._build_fts(batch))

        return "".join(lines)

    # =========================================================================
    # Segment Builders
    # =========================================================================

    def _build_msh(self, message: ADTMessage) -> str:
        """Build MSH (Message Header) segment"""
        now = message.recorded_datetime or datetime.now()
        control_id = message.message_control_id or str(uuid.uuid4())[:10]

        fields = [
            "MSH",
            self.ENCODING_CHARS,                    # MSH.2 - Encoding Characters
            message.ehr_name or "NextGen",          # MSH.3 - Sending Application
            message.agency_code,                    # MSH.4 - Sending Facility
            "CSBDX",                                # MSH.5 - Receiving Application
            "DBHDS",                                # MSH.6 - Receiving Facility
            self._format_datetime(now),             # MSH.7 - Date/Time of Message
            "",                                     # MSH.8 - Security
            message.message_type.value,             # MSH.9 - Message Type
            control_id,                             # MSH.10 - Message Control ID
            "P",                                    # MSH.11 - Processing ID (P=Production)
            "2.8"                                   # MSH.12 - Version ID
        ]

        return self._join_fields(fields)

    def _build_evn(self, message: ADTMessage) -> str:
        """Build EVN (Event) segment"""
        recorded = message.recorded_datetime or datetime.now()
        occurred = message.event_occurred or recorded

        # EVN.5 - Operator ID (ID^LastName^FirstName)
        operator = ""
        if message.operator_id:
            operator_parts = [message.operator_id]
            if message.operator_last_name:
                operator_parts.append(message.operator_last_name)
            if message.operator_first_name:
                operator_parts.append(message.operator_first_name)
            operator = self.COMPONENT_SEP.join(operator_parts)

        fields = [
            "EVN",
            "",                                     # EVN.1 - Event Type Code (deprecated)
            self._format_datetime(recorded),        # EVN.2 - Recorded Date/Time
            "",                                     # EVN.3 - Date/Time Planned Event
            "",                                     # EVN.4 - Event Reason Code
            operator,                               # EVN.5 - Operator ID
            self._format_datetime(occurred),        # EVN.6 - Event Occurred
            message.agency_code                     # EVN.7 - Event Facility
        ]

        return self._join_fields(fields)

    def _build_pid(self, patient: Patient) -> str:
        """Build PID (Patient Identification) segment"""
        # PID.5 - Patient Name (LastName^FirstName^MiddleName)
        name_parts = [patient.last_name, patient.first_name]
        if patient.middle_name:
            name_parts.append(patient.middle_name)
        patient_name = self.COMPONENT_SEP.join(name_parts)

        # PID.11 - Address (Street^^City^State^ZIP^^^^FIPS)
        address = ""
        if any([patient.street_address, patient.city, patient.state, patient.zip_code]):
            addr_parts = [
                patient.street_address or "",
                "",  # Other designation
                patient.city or "",
                patient.state or "",
                patient.zip_code or "",
                "",  # Country
                "",  # Address type
                "",  # Other geographic designation
                patient.county_fips or ""
            ]
            address = self.COMPONENT_SEP.join(addr_parts)

        # PID.13 - Phone (Number^^^Email)
        phone = ""
        if patient.phone or patient.email:
            phone_parts = [
                patient.phone or "",
                "",  # Telecom use code
                "",  # Telecom equipment type
                patient.email or ""
            ]
            phone = self.COMPONENT_SEP.join(phone_parts)

        fields = [
            "PID",
            "",                                     # PID.1 - Set ID
            patient.consumer_id,                    # PID.2 - Patient ID (External)
            "",                                     # PID.3 - Patient Identifier List
            "",                                     # PID.4 - Alternate Patient ID
            patient_name,                           # PID.5 - Patient Name
            "",                                     # PID.6 - Mother's Maiden Name
            self._format_date(patient.date_of_birth),  # PID.7 - Date of Birth
            patient.gender_code or "",              # PID.8 - Sex
            "",                                     # PID.9 - Patient Alias
            patient.race_code or "",                # PID.10 - Race
            address,                                # PID.11 - Patient Address
            "",                                     # PID.12 - County Code
            phone,                                  # PID.13 - Phone Number - Home
            "",                                     # PID.14 - Phone Number - Business
            "",                                     # PID.15 - Primary Language
            "",                                     # PID.16 - Marital Status
            "",                                     # PID.17 - Religion
            "",                                     # PID.18 - Patient Account Number
            patient.ssn or "",                      # PID.19 - SSN Number
            "",                                     # PID.20 - Driver's License Number
            "",                                     # PID.21 - Mother's Identifier
            patient.hispanic_origin_code or "",     # PID.22 - Ethnic Group
            "",                                     # PID.23 - Birth Place
            "",                                     # PID.24 - Multiple Birth Indicator
            "",                                     # PID.25 - Birth Order
            "",                                     # PID.26 - Citizenship
            patient.military_status or ""           # PID.27 - Veterans Military Status
        ]

        return self._join_fields(fields)

    def _build_pv1(self, visit: PatientVisit) -> str:
        """Build PV1 (Patient Visit) segment"""
        fields = [
            "PV1",
            "",                                     # PV1.1 - Set ID
            visit.patient_class or "O",             # PV1.2 - Patient Class
            "",                                     # PV1.3-17 - Various visit info
            "", "", "", "", "", "", "", "", "", "", "", "", "",
            visit.referral_source_code or "",       # PV1.18 - Patient Type
            visit.visit_number,                     # PV1.19 - Visit Number
            "",                                     # PV1.20-35 - Various fields
            "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
            visit.discharge_status or "",           # PV1.36 - Discharge Disposition
            "",                                     # PV1.37-43 - Various fields
            "", "", "", "", "", "", "",
            self._format_date(visit.admission_date),   # PV1.44 - Admit Date/Time
            self._format_date(visit.discharge_date)    # PV1.45 - Discharge Date/Time
        ]

        return self._join_fields(fields)

    def _build_dg1(self, dx: Diagnosis) -> str:
        """Build DG1 (Diagnosis) segment"""
        # DG1.5 - Diagnosis Date/Time (Start^End)
        dx_datetime = ""
        if dx.diagnosis_start_date:
            dx_parts = [self._format_date(dx.diagnosis_start_date)]
            if dx.diagnosis_end_date:
                dx_parts.append(self._format_date(dx.diagnosis_end_date))
            dx_datetime = self.COMPONENT_SEP.join(dx_parts)

        fields = [
            "DG1",
            str(dx.set_id),                         # DG1.1 - Set ID
            "",                                     # DG1.2 - Diagnosis Coding Method
            dx.diagnosis_code,                      # DG1.3 - Diagnosis Code
            "",                                     # DG1.4 - Diagnosis Description
            dx_datetime,                            # DG1.5 - Diagnosis Date/Time
            dx.diagnosis_type                       # DG1.6 - Diagnosis Type
        ]

        return self._join_fields(fields)

    def _build_pr1(self, proc: Procedure) -> str:
        """Build PR1 (Procedure) segment"""
        # PR1.3 - Procedure Code (Code^^CodingSystem)
        proc_code = self.COMPONENT_SEP.join([
            proc.procedure_code,
            "",
            proc.coding_system
        ])

        # PR1.16 - Modifiers (tilde-separated)
        modifiers = ""
        if proc.modifiers:
            modifiers = self.REPEAT_SEP.join(proc.modifiers)

        fields = [
            "PR1",
            str(proc.set_id),                       # PR1.1 - Set ID
            "",                                     # PR1.2 - Procedure Coding Method
            proc_code,                              # PR1.3 - Procedure Code
            "",                                     # PR1.4 - Procedure Description
            self._format_datetime(proc.procedure_datetime),  # PR1.5 - Procedure Date/Time
            proc.service_modality or "",            # PR1.6 - Procedure Functional Type
            "",                                     # PR1.7-15 - Various fields
            "", "", "", "", "", "", "", "",
            modifiers,                              # PR1.16 - Procedure Code Modifier
            "",                                     # PR1.17-18 - Various fields
            "", "",
            proc.procedure_identifier or "",        # PR1.19 - Procedure Identifier
            proc.action_code or "A",                # PR1.20 - Procedure Action Code
            "",                                     # PR1.21-22 - Various fields
            "", "",
            proc.service_location or ""             # PR1.23 - Procedure DRG Type
        ]

        return self._join_fields(fields)

    def _build_in1(self, ins: Insurance) -> str:
        """Build IN1 (Insurance) segment"""
        fields = [
            "IN1",
            str(ins.set_id),                        # IN1.1 - Set ID
            ins.plan_id,                            # IN1.2 - Insurance Plan ID
            ins.company_id,                         # IN1.3 - Insurance Company ID
            "",                                     # IN1.4-14 - Various fields
            "", "", "", "", "", "", "", "", "", "",
            ins.insurance_type or "",               # IN1.15 - Plan Type
            "",                                     # IN1.16-35 - Various fields
            "", "", "", "", "", "", "", "", "", "",
            "", "", "", "", "", "", "", "", "", "",
            ins.medicaid_number or ""               # IN1.36 - Policy Number
        ]

        return self._join_fields(fields)

    def _build_zaa(self, zaa: ZAASegment) -> str:
        """Build ZAA (Custom DBHDS) segment - 52 fields"""
        fields = [
            "ZAA",
            zaa.type_of_residence or "",            # ZAA.1
            zaa.school_attendance or "",            # ZAA.2
            zaa.education_level or "",              # ZAA.3
            zaa.employment_status or "",            # ZAA.4
            zaa.prior_episodes or "",               # ZAA.5
            zaa.drug_type_primary or "",            # ZAA.6
            zaa.method_primary or "",               # ZAA.7
            zaa.frequency_primary or "",            # ZAA.8
            zaa.age_first_use_primary or "",        # ZAA.9
            zaa.drug_type_secondary or "",          # ZAA.10
            zaa.method_secondary or "",             # ZAA.11
            zaa.frequency_secondary or "",          # ZAA.12
            zaa.age_first_use_secondary or "",      # ZAA.13
            zaa.drug_type_tertiary or "",           # ZAA.14
            zaa.method_tertiary or "",              # ZAA.15
            zaa.frequency_tertiary or "",           # ZAA.16
            zaa.age_first_use_tertiary or "",       # ZAA.17
            "",                                     # ZAA.18
            "",                                     # ZAA.19
            "",                                     # ZAA.20
            zaa.system_transaction_type or "",      # ZAA.21
            "",                                     # ZAA.22
            "",                                     # ZAA.23
            self._format_date(zaa.first_available_appointment),  # ZAA.24
            "",                                     # ZAA.25
            zaa.independent_living_status or "",    # ZAA.26
            zaa.pregnant_status or "",              # ZAA.27
            zaa.gender_identity or "",              # ZAA.28
            zaa.smi_sed_status or ""                # ZAA.29
            # Additional fields up to 52 can be added as needed
        ]

        return self._join_fields(fields)

    def _build_zbb(self, zbb: ZBBSegment) -> str:
        """
        Build ZBB (Preadmission Screening) segment - NEW in V2.1

        Document Reference: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1
        Sample: ZBB|20251210|freetext|01A|01A|01A|01A|01A|01A|01A~02A|01A|01A|freetext|P|01A~02A|01A|D|
        """
        # ZBB.9 - Screening Indicators (repeatable with ~)
        indicators = ""
        if zbb.screening_indicators:
            indicators = self.REPEAT_SEP.join(zbb.screening_indicators)

        # ZBB.14 - Services Recommended (repeatable with ~)
        services = ""
        if zbb.services_recommended:
            services = self.REPEAT_SEP.join(zbb.services_recommended)

        fields = [
            "ZBB",
            self._format_date(zbb.screening_date),   # ZBB.1 - Screening Date
            zbb.screening_notes or "",               # ZBB.2 - Screening Notes (freetext)
            zbb.primary_result or "",                # ZBB.3 - Primary Screening Result
            zbb.secondary_result or "",              # ZBB.4 - Secondary Screening Result
            zbb.mental_health_screening or "",       # ZBB.5 - Mental Health Screening
            zbb.substance_use_screening or "",       # ZBB.6 - Substance Use Screening
            zbb.dd_screening or "",                  # ZBB.7 - DD Screening
            zbb.crisis_screening or "",              # ZBB.8 - Crisis Screening
            indicators,                              # ZBB.9 - Screening Indicators (repeatable)
            zbb.followup_required or "",             # ZBB.10 - Follow-up Required
            zbb.referral_made or "",                 # ZBB.11 - Referral Made
            zbb.additional_notes or "",              # ZBB.12 - Additional Notes (freetext)
            zbb.screening_status or "",              # ZBB.13 - Screening Status (P/C)
            services,                                # ZBB.14 - Services Recommended (repeatable)
            zbb.priority_level or "",                # ZBB.15 - Priority Level
            zbb.disposition or ""                    # ZBB.16 - Disposition (D/A/R)
        ]

        return self._join_fields(fields)

    # =========================================================================
    # Batch File Wrappers
    # =========================================================================

    def _build_fhs(self, batch: BatchFile) -> str:
        """Build FHS (File Header Segment)"""
        now = batch.created_datetime or datetime.now()
        fields = [
            "FHS",
            self.ENCODING_CHARS,
            "NextGen",                              # FHS.3 - File Sending Application
            batch.agency_code,                      # FHS.4 - File Sending Facility
            "CSBDX",                                # FHS.5 - File Receiving Application
            "DBHDS",                                # FHS.6 - File Receiving Facility
            self._format_datetime(now),             # FHS.7 - File Creation Date/Time
            "",                                     # FHS.8 - File Security
            "",                                     # FHS.9 - File Name/ID
            "",                                     # FHS.10 - File Header Comment
            batch.batch_id or str(uuid.uuid4())[:10]  # FHS.11 - File Control ID
        ]
        return self._join_fields(fields) + self.segment_terminator

    def _build_bhs(self, batch: BatchFile) -> str:
        """Build BHS (Batch Header Segment)"""
        now = batch.created_datetime or datetime.now()
        fields = [
            "BHS",
            self.ENCODING_CHARS,
            "NextGen",                              # BHS.3 - Batch Sending Application
            batch.agency_code,                      # BHS.4 - Batch Sending Facility
            "CSBDX",                                # BHS.5 - Batch Receiving Application
            "DBHDS",                                # BHS.6 - Batch Receiving Facility
            self._format_datetime(now),             # BHS.7 - Batch Creation Date/Time
            "",                                     # BHS.8 - Batch Security
            "",                                     # BHS.9 - Batch Name/ID
            "",                                     # BHS.10 - Batch Comment
            batch.batch_id or str(uuid.uuid4())[:10]  # BHS.11 - Batch Control ID
        ]
        return self._join_fields(fields) + self.segment_terminator

    def _build_bts(self, batch: BatchFile) -> str:
        """Build BTS (Batch Trailer Segment)"""
        fields = [
            "BTS",
            str(len(batch.valid_messages)),         # BTS.1 - Batch Message Count
            "",                                     # BTS.2 - Batch Comment
            ""                                      # BTS.3 - Batch Totals
        ]
        return self._join_fields(fields) + self.segment_terminator

    def _build_fts(self, batch: BatchFile) -> str:
        """Build FTS (File Trailer Segment)"""
        fields = [
            "FTS",
            "1",                                    # FTS.1 - File Batch Count
            ""                                      # FTS.2 - File Trailer Comment
        ]
        return self._join_fields(fields) + self.segment_terminator

    # =========================================================================
    # Helper Methods
    # =========================================================================

    def _join_fields(self, fields: List[str]) -> str:
        """Join fields with field separator, handling MSH specially"""
        if fields[0] == "MSH":
            # MSH.1 is the field separator itself, so we handle it specially
            return fields[0] + self.FIELD_SEP + self.FIELD_SEP.join(fields[1:])
        return self.FIELD_SEP.join(fields)

    def _format_datetime(self, dt: Optional[datetime]) -> str:
        """Format datetime as HL7 timestamp (YYYYMMDDhhmmss)"""
        if dt is None:
            return ""
        return dt.strftime("%Y%m%d%H%M%S")

    def _format_date(self, d: Optional[date]) -> str:
        """Format date as HL7 date (YYYYMMDD)"""
        if d is None:
            return ""
        return d.strftime("%Y%m%d")


# =========================================================================
# Convenience functions
# =========================================================================

def build_hl7_message(message: ADTMessage) -> str:
    """Convenience function to build an HL7 message"""
    builder = HL7Builder()
    return builder.build_message(message)


def build_hl7_batch(batch: BatchFile) -> str:
    """Convenience function to build an HL7 batch file"""
    builder = HL7Builder()
    return builder.build_batch(batch)
