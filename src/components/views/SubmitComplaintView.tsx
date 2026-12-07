/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Send,
  MapPin,
  Camera,
  Building,
  UserCheck,
  Shield,
  Layers,
  GraduationCap,
  Navigation,
} from 'lucide-react';
import {
  ComplaintCategory,
  ComplaintDepartment,
  ComplaintPriority,
  SanitationIssueType,
  StudentBranch,
  UserRole,
  UserProfile,
  StructuredLocation,
  LocationCoordinates,
  CampusBlock,
} from '../../types/index.ts';
import {
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
  COMPLAINT_DEPARTMENTS,
  COMPLAINT_DEPARTMENT_METADATA,
  isValidComplaintDepartment,
  CATEGORY_LABELS,
  SANITATION_ISSUE_LABELS,
  CAMPUS_ACADEMIC_BLOCKS,
  CAMPUS_OTHER_FACILITIES,
  CAMPUS_FLOORS,
  doesFacilityHaveFloors,
  formatLocationSummary,
  validateInstitutionalEmail,
  validateStudentBranch,
  validateCMRIT_USN,
  validateExactLocation,
} from '../../core/validation.ts';
import { complaintService } from '../../services/complaintService.ts';
import { routingService, ResolvedRouting } from '../../services/routingService.ts';
import { appLogger } from '../../core/logger.ts';
import { ValidationError } from '../../core/errors.ts';

interface SubmitComplaintViewProps {
  activeRole: UserRole;
  currentUser?: UserProfile;
  onSuccess: (trackingNumber: string) => void;
}

export const SubmitComplaintView: React.FC<SubmitComplaintViewProps> = ({
  activeRole,
  currentUser,
  onSuccess,
}) => {
  // Institutional Submitter Profile
  const [email, setEmail] = useState(currentUser?.email || 'rohit.21cs@cmrit.ac.in');
  const [name, setName] = useState(currentUser?.name || 'Rohit Sharma');
  const [usn, setUsn] = useState(currentUser?.usn || (activeRole === 'teacher' ? '' : '1CR21CS142'));
  const [designation, setDesignation] = useState(currentUser?.designation || '');
  const [branch, setBranch] = useState<StudentBranch>(currentUser?.branch || 'CSE');

  // Mandatory Target Department (8 options: Sanitary / Maintenance, ECE, AIML, CSE, CSDS, CSML, ISE, Other)
  const [selectedDepartment, setSelectedDepartment] = useState<ComplaintDepartment | ''>('');

  // Academic branch relevant to the issue (synced when an academic branch is selected as target department)
  const [relevantBranch, setRelevantBranch] = useState<StudentBranch>(currentUser?.branch || 'CSE');

  // Grievance Category & Priority (Dedicated Sanitation & Cleanliness by default)
  const [category, setCategory] = useState<ComplaintCategory>('cleanliness_hygiene');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');

  // Initial form values per Requirements:
  // - Issue: Dirty or unhygienic washroom
  // - Floor: Ground floor
  // - Building: Not provided (empty)
  // - Landmark: Not provided (empty)
  // - Exact Location to Inspect / Resolve: Not provided (empty, mandatory)
  // - Description: Not provided (empty, mandatory)
  const [issueType, setIssueType] = useState<SanitationIssueType>('dirty_unhygienic_washroom');
  const [building, setBuilding] = useState<string>(''); // Not provided initially
  const [floor, setFloor] = useState<string>('Ground floor'); // Ground floor initially
  const [facility, setFacility] = useState<string>("Men's Washroom Wing A");
  const [landmark, setLandmark] = useState<string>(''); // Not provided initially
  const [exactLocation, setExactLocation] = useState<string>(''); // Not provided initially (Mandatory manual text input)
  const [additionalDirections, setAdditionalDirections] = useState<string>('');
  const [title, setTitle] = useState('Dirty or unhygienic washroom facility needs immediate cleaning');
  const [description, setDescription] = useState<string>(''); // Not provided initially

  // Campus blocks list including any admin-added custom blocks
  const [customBlocks, setCustomBlocks] = useState<CampusBlock[]>([]);

  // Optional Location Map-Pin Coordinates
  const [enableMapPin, setEnableMapPin] = useState(false);
  const [coordinates, setCoordinates] = useState<LocationCoordinates | undefined>(undefined);

  // Optional Photo Upload
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Resolved routing preview from routing directory
  const [routingPreview, setRoutingPreview] = useState<ResolvedRouting | undefined>(undefined);

  // State feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Load custom campus blocks
  useEffect(() => {
    routingService.getCampusBlocks().then((res) => {
      setCustomBlocks(res);
    });
  }, []);

  // Step state: 'form' -> 'review' -> 'success'
  const [step, setStep] = useState<'form' | 'review' | 'success'>('form');
  const [createdTrackingNumber, setCreatedTrackingNumber] = useState<string>('');

  const isOwnBranchLocked = (activeRole === 'student' || activeRole === 'teacher') && Boolean(currentUser?.branch);

  // Keep own branch locked to registered user department for students & teachers
  useEffect(() => {
    if (isOwnBranchLocked && currentUser?.branch) {
      setBranch(currentUser.branch);
    }
  }, [isOwnBranchLocked, currentUser?.branch]);

  // Keep relevantBranch aligned if user selects one of the 6 academic branches as Target Department
  useEffect(() => {
    if (selectedDepartment && SUPPORTED_BRANCHES.includes(selectedDepartment as StudentBranch)) {
      setRelevantBranch(selectedDepartment as StudentBranch);
    }
  }, [selectedDepartment]);

  // Dynamically resolve and display intended recipient based on selectedDepartment (fallback to category/branch)
  useEffect(() => {
    routingService
      .resolveRouting({
        category,
        studentBranch: branch,
        relevantBranch:
          selectedDepartment && SUPPORTED_BRANCHES.includes(selectedDepartment as StudentBranch)
            ? (selectedDepartment as StudentBranch)
            : relevantBranch,
        selectedDepartment: selectedDepartment || undefined,
        building,
      })
      .then((res) => {
        setRoutingPreview(res);
      });
  }, [category, branch, relevantBranch, selectedDepartment, building]);

  // Handle optional photo selection
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setValidationError('Selected photograph exceeds 5MB size limit.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Preset Campus Coordinates (CMRIT AECS Layout Bengaluru)
  const handleSelectCampusZone = (lat: number, lng: number) => {
    setCoordinates({ latitude: lat, longitude: lng });
    appLogger.info('LOCATION_PIN', 'User explicitly selected campus coordinates', { lat, lng });
  };

  // Check if current facility requires/uses floors
  const hasFloorField = doesFacilityHaveFloors(building);

  // Location summary computation
  const locationSummary = formatLocationSummary({
    building,
    floor: hasFloorField ? floor : undefined,
    facility,
    landmark,
    exactLocation,
  });

  const validateForm = (): boolean => {
    setValidationError(null);

    // 0. Validate Mandatory Target Department Selection (8 canonical options)
    if (!selectedDepartment || !isValidComplaintDepartment(selectedDepartment)) {
      setValidationError(
        'Please select a target department (Sanitary / Maintenance, ECE, AIML, CSE, CSDS, CSML, ISE, or Other) before submission.'
      );
      return false;
    }

    // 1. Validate Institutional Email
    const emailCheck = validateInstitutionalEmail(email);
    if (!emailCheck.valid) {
      setValidationError(emailCheck.reason || 'Invalid institutional email');
      appLogger.warn('SUBMIT_FORM', 'Form validation failed: email domain invalid', { email });
      return false;
    }

    // 2. Validate Submitter Registered Branch
    if (!validateStudentBranch(branch)) {
      setValidationError(`Branch ${branch} is not one of the authorized CMRIT engineering branches.`);
      return false;
    }

    // 3. Validate USN (Students only)
    if (activeRole !== 'teacher' && usn.trim() && !validateCMRIT_USN(usn)) {
      setValidationError('Invalid USN format. CMRIT USNs must start with 1CR (e.g., 1CR21CS142).');
      return false;
    }

    // 4. Validate Campus Block / Building
    if (!building || !building.trim()) {
      setValidationError(
        'Campus Block or Facility is required before submission. Please select the location where the issue occurred.'
      );
      return false;
    }

    // 5. Validate Exact Location to Inspect / Resolve
    const exactLocCheck = validateExactLocation(exactLocation);
    if (!exactLocCheck.valid) {
      setValidationError(exactLocCheck.reason || 'The "Exact Location to Inspect / Resolve" is required.');
      return false;
    }

    // 6. Validate Title & Description
    if (!title.trim() || title.trim().length < 5) {
      setValidationError('Complaint title must be at least 5 characters long.');
      return false;
    }

    if (!description.trim() || description.trim().length < 15) {
      setValidationError(
        'Detailed description is required before submission (minimum 15 characters). Please describe the problem clearly.'
      );
      return false;
    }

    return true;
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      setStep('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFinalSubmit = async () => {
    if (!validateForm()) {
      setStep('form');
      return;
    }

    setIsSubmitting(true);
    setValidationError(null);

    try {
      const emailCheck = validateInstitutionalEmail(email);
      const structuredLocation: StructuredLocation = {
        building: building.trim(),
        floor: hasFloorField ? floor.trim() : undefined,
        facility: facility.trim() || undefined,
        landmark: landmark.trim() || undefined,
        exactLocation: exactLocation.trim(),
        additionalDirections: additionalDirections.trim() || undefined,
      };

      const newComplaint = await complaintService.createComplaint({
        title,
        description,
        category,
        issueType: category === 'cleanliness_hygiene' ? issueType : undefined,
        priority,
        branch,
        selectedDepartment: selectedDepartment as ComplaintDepartment,
        relevantBranch:
          selectedDepartment && SUPPORTED_BRANCHES.includes(selectedDepartment as StudentBranch)
            ? (selectedDepartment as StudentBranch)
            : undefined,
        structuredLocation,
        coordinates,
        studentId: currentUser?.uid || 'cmrit-sample-student-01',
        studentName: currentUser?.name || name.trim() || 'CMRIT Member',
        studentEmail: currentUser?.email || emailCheck.normalizedEmail || email.trim(),
        studentBranch: branch,
        submittedByUserId: currentUser?.uid || 'cmrit-sample-student-01',
        submittedByRole: activeRole,
        photoUrl: photoPreview || undefined,
      });

      setCreatedTrackingNumber(newComplaint.trackingNumber);
      setSuccessMessage(
        `Grievance successfully registered and routed in Cloud Firestore! Tracking ID: ${newComplaint.trackingNumber}`
      );
      setStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setIsSubmitting(false);
    } catch (err: unknown) {
      setIsSubmitting(false);
      const msg = err instanceof ValidationError ? err.message : 'Failed to file grievance in database.';
      setValidationError(msg);
      appLogger.error('SUBMIT_FORM', 'Grievance creation threw an error', { error: String(err) });
    }
  };

  const handleResetForNew = () => {
    setDescription('');
    setExactLocation('');
    setPhotoPreview(null);
    setCreatedTrackingNumber('');
    setSuccessMessage(null);
    setValidationError(null);
    setStep('form');
  };

  // STEP 3: Post-Submission Confirmation Screen
  if (step === 'success') {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-6 shadow-xs">
          <div className="w-16 h-16 rounded-full bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Complaint Successfully Registered
            </h1>
            <p className="text-sm text-slate-500">
              Your grievance has been safely logged in Cloud Firestore and automatically dispatched to the authorized coordinator.
            </p>
          </div>

          {/* Prominent Complaint ID Card */}
          <div className="p-6 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
              Official Complaint Tracking ID
            </span>
            <div className="text-2xl font-mono font-bold text-slate-900 tracking-wider">
              {createdTrackingNumber}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto pt-1">
              Please save this ID. You can use it to track real-time inspection updates, faculty actions, and resolution progress at any time.
            </p>
          </div>

          {/* Plain English Instructions */}
          <div className="p-4 bg-teal-50/60 border border-teal-100 rounded-md text-left text-xs text-teal-900 space-y-2">
            <span className="font-semibold block text-teal-950">Next Steps & Email Delivery:</span>
            <ul className="space-y-1 list-disc list-inside text-teal-800">
              <li>An automated confirmation email has been dispatched to your institutional inbox ({email}).</li>
              <li>The responsible coordinator will inspect the issue at the recorded location.</li>
              <li>When the issue is resolved, you will receive a formal resolution email with the corrective action summary.</li>
            </ul>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={() => onSuccess(createdTrackingNumber)}
              className="w-full sm:w-auto px-6 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md shadow-xs transition-colors cursor-pointer"
            >
              Track This Complaint Now &rarr;
            </button>
            <button
              onClick={handleResetForNew}
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors cursor-pointer"
            >
              Raise Another Complaint
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STEP 2: Review & Confirmation Screen
  if (step === 'review') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6 shadow-xs">
          <div className="border-b border-slate-200 pb-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-700 block mb-1">
              Step 2 of 2: Verification
            </span>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Review Your Grievance Details
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Please verify the inspection location and description before submitting to the campus maintenance desk.
            </p>
          </div>

          {validationError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Review Details Table */}
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
            <div className="p-3.5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-semibold text-slate-500 uppercase tracking-wider">Complaint Title</span>
              <span className="font-bold text-slate-900 sm:text-right">{title}</span>
            </div>

            <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-semibold text-slate-500 uppercase tracking-wider">Category & Priority</span>
              <span className="text-slate-800 sm:text-right">
                {CATEGORY_LABELS[category] || category} · <strong className="uppercase">{priority}</strong> Priority
              </span>
            </div>

            <div className="p-3.5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-semibold text-slate-500 uppercase tracking-wider">Target Department *</span>
              <span className="font-mono font-bold text-teal-900 sm:text-right">
                {selectedDepartment} — {selectedDepartment ? COMPLAINT_DEPARTMENT_METADATA[selectedDepartment].description : ''}
              </span>
            </div>

            <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-semibold text-slate-500 uppercase tracking-wider">
                Submitter Profile ({activeRole === 'teacher' ? 'Teacher' : 'Student'})
              </span>
              <span className="font-mono text-slate-800 sm:text-right">
                {branch} ({name} · {activeRole === 'teacher' ? (designation || 'Faculty') : (usn || 'Student')})
              </span>
            </div>

            <div className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <span className="font-semibold text-slate-500 uppercase tracking-wider shrink-0">Physical Location</span>
              <span className="text-slate-900 font-medium sm:text-right">
                {building} {hasFloorField ? `· ${floor}` : ''} {facility ? `· ${facility}` : ''}
                {landmark ? ` (Near ${landmark})` : ''}
              </span>
            </div>

            <div className="p-3.5 bg-amber-50/40 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <span className="font-semibold text-amber-900 uppercase tracking-wider shrink-0">
                Exact Inspection Spot *
              </span>
              <span className="font-bold text-amber-950 sm:text-right">
                {exactLocation}
              </span>
            </div>

            <div className="p-3.5 flex flex-col gap-1.5">
              <span className="font-semibold text-slate-500 uppercase tracking-wider">Description of Issue</span>
              <p className="text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3 rounded border border-slate-200">
                {description}
              </p>
            </div>

            {photoPreview && (
              <div className="p-3.5 flex items-center justify-between">
                <span className="font-semibold text-slate-500 uppercase tracking-wider">Supporting Attachment</span>
                <img src={photoPreview} alt="Attached" className="w-16 h-12 object-cover rounded border border-slate-200" />
              </div>
            )}

            <div className="p-3.5 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-semibold text-slate-500 uppercase tracking-wider">Designated Routing</span>
              <span className="text-teal-800 font-medium sm:text-right">
                {routingPreview?.departmentName || 'Department Coordinator Office'} &rarr; {routingPreview?.coordinatorName || 'Assigned Coordinator'} ({routingPreview?.coordinatorEmail})
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStep('form')}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors cursor-pointer"
            >
              &larr; Edit Details
            </button>

            <button
              type="button"
              onClick={handleFinalSubmit}
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md shadow-xs transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Registering Grievance...' : 'Confirm & Submit Grievance'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="border-b border-slate-200 pb-4 mb-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
            <span>Official Campus Care Intake</span>
            <span aria-hidden="true">·</span>
            <span>CMR Institute of Technology</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Campus Grievance & Facility Intake Form
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Intelligently separates academic branch routing from facility/sanitation routing. Connected directly to Cloud Firestore.
          </p>
        </div>

        {/* Intended Recipient & Routing Policy Strip (Requirement 1 & 4) */}
        <div className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-indigo-600" />
              Intended Recipient & Automated Routing Policy
            </span>
            <span
              className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                routingPreview?.routingType === 'branch'
                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              {routingPreview?.routingType === 'branch' ? 'Branch Coordinator' : 'Facility Service'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-slate-600 border-t border-slate-200">
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500 block">Responsible Unit:</span>
              <span className="font-medium text-slate-900">{routingPreview?.departmentName}</span>
              <span className="block text-[11px] text-slate-500 font-mono">Target: {routingPreview?.targetId}</span>
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500 block">Assigned Coordinator:</span>
              <span className="font-medium text-slate-900">{routingPreview?.coordinatorName}</span>
              <span className="block text-[11px] text-slate-500 font-mono">{routingPreview?.coordinatorEmail}</span>
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500 block">Supervising HOD / Head:</span>
              <span className="font-medium text-slate-900">{routingPreview?.hodName}</span>
              <span className="block text-[11px] text-slate-500 font-mono">{routingPreview?.hodEmail}</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-start gap-1.5 text-[11px] text-slate-600">
            <Navigation className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
            <span>
              <strong>Routing Logic:</strong> {routingPreview?.routingReason || 'Evaluating routing policy...'}{' '}
              Complaints go directly to the Department Coordinator (never auto-assigned to teachers).
            </span>
          </div>
        </div>

        {/* Error Alert (Preserves Form Data on Failure) */}
        {validationError && (
          <div className="mb-6 p-3.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-900 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-950">Submission Blocked</p>
              <p className="text-rose-800">{validationError}</p>
            </div>
          </div>
        )}

        {/* Success Alert */}
        {successMessage && (
          <div className="mb-6 p-3.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-950">Database Write Confirmed</p>
              <p className="text-emerald-800">{successMessage}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleProceedToReview} className="space-y-6">
          {/* SECTION 1: Category & Problem Classification */}
          <div className="space-y-4 border-b border-slate-200 pb-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-slate-600" />
              1. Category & Problem Classification
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="complaint-category" className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Category *
                </label>
                <select
                  id="complaint-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 font-medium"
                >
                  <option value="cleanliness_hygiene">Sanitation & Cleanliness (Dedicated)</option>
                  <option value="academic">Academic & Curriculum Support</option>
                  <option value="lab_equipment">Lab Equipment & Computing Facilities</option>
                  <option value="hostel_mess">Hostel, Residential & Mess</option>
                  <option value="infrastructure">Campus Infrastructure & Classrooms</option>
                  <option value="transport">Campus Transport & Bus Services</option>
                  <option value="security_safety">Campus Safety & Physical Security</option>
                  <option value="other">General Campus Grievance</option>
                </select>
              </div>

              {category === 'cleanliness_hygiene' ? (
                <div>
                  <label htmlFor="sanitation-issue-type" className="block text-xs font-semibold text-slate-700 mb-1">
                    Sanitation Issue Type *
                  </label>
                  <select
                    id="sanitation-issue-type"
                    value={issueType}
                    onChange={(e) => setIssueType(e.target.value as SanitationIssueType)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 font-medium"
                  >
                    {Object.entries(SANITATION_ISSUE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label htmlFor="complaint-priority" className="block text-xs font-semibold text-slate-700 mb-1">
                    Urgency / Priority Level *
                  </label>
                  <select
                    id="complaint-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  >
                    <option value="low">Low - Routine observation</option>
                    <option value="medium">Medium - Standard facility cleaning/repair</option>
                    <option value="high">High - Urgent disruption</option>
                    <option value="critical">Critical - Health hazard / immediate intervention</option>
                  </select>
                </div>
              )}
            </div>

            {/* Mandatory 8-Department Selector for BOTH Students and Teachers */}
            <div className="p-3.5 bg-blue-50/60 border border-blue-200 rounded text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-blue-950 font-semibold">
                  <GraduationCap className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Target Department &amp; Automatic Coordinator Routing *</span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider bg-white px-2 py-0.5 rounded border border-blue-200 text-blue-800">
                  Required Selection
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label htmlFor="target-department" className="block text-[11px] font-semibold text-slate-800 mb-1">
                    Select Target Department *
                  </label>
                  <select
                    id="target-department"
                    required
                    value={selectedDepartment}
                    onChange={(e) => setSelectedDepartment(e.target.value as ComplaintDepartment | '')}
                    className={`w-full text-xs px-3 py-2 border rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 font-medium ${
                      !selectedDepartment ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300'
                    }`}
                  >
                    <option value="">-- Select Target Department --</option>
                    {COMPLAINT_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept} — {COMPLAINT_DEPARTMENT_METADATA[dept].description}
                      </option>
                    ))}
                  </select>
                  {!selectedDepartment && (
                    <p className="text-[11px] text-amber-800 mt-1 font-medium">
                      Select the responsible department to route this grievance to its coordinator.
                    </p>
                  )}
                </div>

                <div className="text-[11px] text-blue-900 bg-white/80 p-2.5 rounded border border-blue-100 leading-relaxed">
                  {selectedDepartment ? (
                    <>
                      Automatically routes to the <strong>{selectedDepartment}</strong> Coordinator:{' '}
                      <span className="font-semibold text-slate-900">
                        {routingPreview?.coordinatorName || 'Department Coordinator'}
                      </span>{' '}
                      (<span className="font-mono">{routingPreview?.coordinatorEmail}</span>).
                    </>
                  ) : (
                    <>
                      Complaints submitted by both <strong>Students</strong> and <strong>Teachers</strong> automatically route directly to the coordinator of the selected department.
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: Structured Campus Block & Exact Location */}
          <div className="space-y-4 border-b border-slate-200 pb-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Building className="w-4 h-4 text-slate-600" />
              2. Campus Block & Exact Inspection Location
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="location-building" className="block text-xs font-semibold text-slate-700 mb-1">
                  Campus Block or Facility * <span className="text-rose-600 font-normal">(Required - Not Provided initially)</span>
                </label>
                <select
                  id="location-building"
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  className={`w-full text-xs px-3 py-2 border rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 ${
                    !building ? 'border-amber-300 bg-amber-50/30' : 'border-slate-300'
                  }`}
                >
                  <option value="">-- Select Campus Block / Facility --</option>
                  <optgroup label="ACADEMIC BLOCKS">
                    {CAMPUS_ACADEMIC_BLOCKS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="OTHER FACILITIES">
                    {CAMPUS_OTHER_FACILITIES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </optgroup>
                  {customBlocks.length > 0 && (
                    <optgroup label="ADMINISTRATOR CONFIGURED LOCATIONS">
                      {customBlocks.map((cb) => (
                        <option key={cb.id} value={cb.name}>
                          {cb.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {!building && (
                  <p className="text-[11px] text-amber-700 mt-1 font-medium">
                    Please select the campus block or facility before submitting.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="location-floor" className="block text-xs font-semibold text-slate-700 mb-1">
                  Floor / Level {hasFloorField ? '*' : <span className="text-slate-400 font-normal">(Optional for this facility)</span>}
                </label>
                <select
                  id="location-floor"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  disabled={!hasFloorField}
                  className={`w-full text-xs px-3 py-2 border rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 ${
                    hasFloorField ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-100 text-slate-500'
                  }`}
                >
                  {hasFloorField ? (
                    CAMPUS_FLOORS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))
                  ) : (
                    <option value="">Not applicable for this facility</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="location-facility" className="block text-xs font-semibold text-slate-700 mb-1">
                  Specific Room, Washroom, Corridor or Area <span className="text-slate-400 font-normal">(Optional context)</span>
                </label>
                <input
                  id="location-facility"
                  type="text"
                  value={facility}
                  onChange={(e) => setFacility(e.target.value)}
                  placeholder="e.g. Washroom beside Room 101, Corridor near staircase"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div>
                <label htmlFor="location-landmark" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nearby Landmark or Directions <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="location-landmark"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Opposite Chemistry Lab 102, Beside Elevator 2"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            {/* MANDATORY MANUAL TEXT INPUT: "Exact Location to Inspect / Resolve" (Requirement 2) */}
            <div>
              <label htmlFor="location-exact" className="block text-xs font-bold text-slate-900 mb-1 flex items-center justify-between">
                <span>
                  Exact Location to Inspect / Resolve * <span className="text-rose-600 font-normal">(Manual Detailed Description)</span>
                </span>
                <span className="text-[11px] font-normal text-slate-500 font-mono">
                  {exactLocation.trim().length} chars
                </span>
              </label>
              <textarea
                id="location-exact"
                rows={2}
                required
                value={exactLocation}
                onChange={(e) => setExactLocation(e.target.value)}
                placeholder="e.g. Block A, ground floor, washroom beside Room 101 or Block B, first floor, classroom B-105 near the east staircase"
                className={`w-full text-xs px-3 py-2 border rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 resize-none ${
                  !exactLocation.trim() ? 'border-amber-300 bg-amber-50/20' : 'border-slate-300'
                }`}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Enter precise physical details so the inspection coordinator or janitorial team can locate the problem immediately without asking you to repeat it.
              </p>
            </div>

            {/* Optional Additional Directions */}
            <div>
              <label htmlFor="location-directions" className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Additional Directions
              </label>
              <input
                id="location-directions"
                type="text"
                value={additionalDirections}
                onChange={(e) => setAdditionalDirections(e.target.value)}
                placeholder="e.g. Take the right wing staircase after the admin foyer"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            {/* MANDATORY LOCATION SUMMARY BANNER */}
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded text-xs text-indigo-900">
              <span className="font-semibold text-indigo-950 flex items-center gap-1.5 mb-1">
                <MapPin className="w-3.5 h-3.5 text-indigo-700" />
                Compiled Location Summary (Generated for Staff Dispatch):
              </span>
              <p className="font-mono text-[11px] text-indigo-900">
                {locationSummary || 'Please select a campus block and enter exact location to preview summary.'}
              </p>
            </div>

            {/* Optional Map Pin Section (Keep coordinates optional and separate) */}
            <div className="pt-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableMapPin}
                    onChange={(e) => {
                      setEnableMapPin(e.target.checked);
                      if (!e.target.checked) setCoordinates(undefined);
                    }}
                    className="rounded text-slate-900 focus:ring-slate-900 cursor-pointer"
                  />
                  <span>Add optional campus map coordinates (Interactive Map Pin)</span>
                </label>
                {coordinates && (
                  <span className="text-[11px] font-mono text-emerald-700">
                    Lat: {coordinates.latitude.toFixed(4)}, Lng: {coordinates.longitude.toFixed(4)}
                  </span>
                )}
              </div>

              {enableMapPin && (
                <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded space-y-2 text-xs">
                  <p className="text-slate-600">
                    Select a zone on the CMRIT AECS Layout campus map to record GPS coordinates:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectCampusZone(12.9669, 77.7123)}
                      className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                        coordinates?.latitude === 12.9669
                          ? 'bg-slate-900 text-white font-medium'
                          : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
                      }`}
                    >
                      Block A & Quad (12.9669, 77.7123)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectCampusZone(12.9672, 77.7126)}
                      className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                        coordinates?.latitude === 12.9672
                          ? 'bg-slate-900 text-white font-medium'
                          : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
                      }`}
                    >
                      Block B & C (12.9672, 77.7126)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectCampusZone(12.9665, 77.7119)}
                      className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                        coordinates?.latitude === 12.9665
                          ? 'bg-slate-900 text-white font-medium'
                          : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
                      }`}
                    >
                      Block E Hostel & Canteen (12.9665, 77.7119)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectCampusZone(12.9675, 77.713)}
                      className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                        coordinates?.latitude === 12.9675
                          ? 'bg-slate-900 text-white font-medium'
                          : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
                      }`}
                    >
                      Sports Complex Grounds (12.9675, 77.7130)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 3: Issue Subject & Detailed Description */}
          <div className="space-y-4 border-b border-slate-200 pb-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-slate-600" />
              3. Issue Subject & Detailed Description
            </h2>

            <div>
              <label htmlFor="issue-title" className="block text-xs font-semibold text-slate-700 mb-1">
                Issue Summary / Title *
              </label>
              <input
                id="issue-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Broken flush lever and water stagnation in washroom"
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <div>
              <label htmlFor="issue-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                Detailed Grievance Description * <span className="text-rose-600 font-normal">(Required - Not Provided initially)</span>
              </label>
              <textarea
                id="issue-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the problem, intensity, disrupted equipment, or supplies required..."
                className={`w-full text-xs px-3 py-2 border rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 resize-none ${
                  !description ? 'border-amber-300 bg-amber-50/20' : 'border-slate-300'
                }`}
              />
              <p className="text-[11px] text-slate-500 mt-1">Minimum 15 characters required for investigation triage.</p>
            </div>

            {/* Optional Photograph Attachment */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Inspection Photograph <span className="text-slate-400 font-normal">(Max 5MB)</span>
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>Choose Image File</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
                {photoPreview && (
                  <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Photo Attached
                  </span>
                )}
              </div>
              {photoPreview && (
                <div className="mt-3 relative w-32 h-24 border border-slate-200 rounded overflow-hidden">
                  <img src={photoPreview} alt="Inspection preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotoPreview(null)}
                    className="absolute top-1 right-1 bg-slate-900/80 text-white rounded-full p-1 text-[10px] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4: Submitter Verification */}
          <div className="space-y-4 border-b border-slate-200 pb-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-slate-600" />
              4. Institutional Submitter Verification
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="submitter-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Institutional Email (@cmrit.ac.in) *
                </label>
                <input
                  id="submitter-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 font-mono"
                />
              </div>

              <div>
                <label htmlFor="submitter-branch" className="block text-xs font-semibold text-slate-700 mb-1">
                  {activeRole === 'teacher' ? 'Registered Faculty Department *' : 'Registered Student Branch *'}
                </label>
                {isOwnBranchLocked && currentUser?.branch ? (
                  <div
                    id="submitter-branch"
                    className="w-full text-xs px-3 py-2 border border-slate-200 rounded bg-slate-100 text-slate-700 font-medium flex items-center justify-between"
                  >
                    <span>
                      {branch} - {BRANCH_METADATA[branch].name}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                      Verified Dept
                    </span>
                  </div>
                ) : (
                  <select
                    id="submitter-branch"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value as StudentBranch)}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  >
                    {SUPPORTED_BRANCHES.map((b) => (
                      <option key={b} value={b}>
                        {b} - {BRANCH_METADATA[b].name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="submitter-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  {activeRole === 'teacher' ? 'Faculty Name *' : 'Student Name *'}
                </label>
                <input
                  id="submitter-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              {activeRole === 'teacher' ? (
                <div>
                  <label htmlFor="submitter-designation" className="block text-xs font-semibold text-slate-700 mb-1">
                    Faculty Designation / Role
                  </label>
                  <input
                    id="submitter-designation"
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Assistant Professor, Lab Faculty"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="submitter-usn" className="block text-xs font-semibold text-slate-700 mb-1">
                    VTU USN (University Seat No.)
                  </label>
                  <input
                    id="submitter-usn"
                    type="text"
                    value={usn}
                    onChange={(e) => setUsn(e.target.value)}
                    placeholder="1CR21CS142"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 font-mono uppercase"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <span>Review Grievance Details &amp; Routing &rarr;</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
