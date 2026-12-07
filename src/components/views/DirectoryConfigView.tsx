/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Shield,
  Save,
  CheckCircle2,
  AlertCircle,
  Building2,
  GraduationCap,
  Plus,
  RefreshCw,
  Power,
  Edit2,
  Check,
  X,
  MapPin,
} from 'lucide-react';
import { DepartmentRouting, BranchCoordinator, CampusBlock, StudentBranch } from '../../types/index.ts';
import { routingService } from '../../services/routingService.ts';
import {
  CAMPUS_ACADEMIC_BLOCKS,
  CAMPUS_OTHER_FACILITIES,
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
} from '../../core/validation.ts';
import { appLogger } from '../../core/logger.ts';

export const DirectoryConfigView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'branches' | 'facilities' | 'locations'>('branches');

  // Branch Coordinators State
  const [branchCoordinators, setBranchCoordinators] = useState<BranchCoordinator[]>([]);
  const [editingBranchId, setEditingBranchId] = useState<StudentBranch | null>(null);
  const [editBranchForm, setEditBranchForm] = useState<Partial<BranchCoordinator>>({});

  // Facility Routings State
  const [facilityRoutings, setFacilityRoutings] = useState<DepartmentRouting[]>([]);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editDeptForm, setEditDeptForm] = useState<Partial<DepartmentRouting>>({});

  // Campus Locations State
  const [customBlocks, setCustomBlocks] = useState<CampusBlock[]>([]);
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationCategory, setNewLocationCategory] = useState<'academic' | 'facility' | 'other'>('facility');
  const [newLocationHasFloors, setNewLocationHasFloors] = useState(true);

  // Status & Feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadAllDirectories();
  }, []);

  const loadAllDirectories = async () => {
    setIsLoading(true);
    try {
      const [branches, facilities, customLocs] = await Promise.all([
        routingService.getBranchCoordinators(),
        routingService.getDepartmentRoutings(),
        routingService.getCampusBlocks(),
      ]);
      setBranchCoordinators(branches);
      setFacilityRoutings(facilities);
      setCustomBlocks(customLocs);
    } catch (err) {
      console.error('Failed to load routing directories:', err);
      setFeedback({ type: 'error', message: 'Failed to load directories from Firestore.' });
    } finally {
      setIsLoading(false);
    }
  };

  // Branch Coordinator Handlers
  const startEditBranch = (bc: BranchCoordinator) => {
    setEditingBranchId(bc.branchId);
    setEditBranchForm({ ...bc });
    setFeedback(null);
  };

  const handleToggleBranchActive = async (bc: BranchCoordinator) => {
    try {
      const updated: BranchCoordinator = { ...bc, isActive: !bc.isActive };
      await routingService.updateBranchCoordinator(updated);
      setFeedback({
        type: 'success',
        message: `${bc.branchId} Coordinator ${updated.isActive ? 'activated' : 'deactivated'} in Firestore.`,
      });
      await loadAllDirectories();
    } catch (err) {
      setFeedback({ type: 'error', message: `Failed to update status: ${String(err)}` });
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBranchId || !editBranchForm) return;

    try {
      const current = branchCoordinators.find((b) => b.branchId === editingBranchId);
      if (!current) return;

      const updated: BranchCoordinator = {
        ...current,
        coordinatorUserId: (editBranchForm.coordinatorUserId || current.coordinatorUserId).trim(),
        coordinatorName: (editBranchForm.coordinatorName || current.coordinatorName).trim(),
        coordinatorEmail: (editBranchForm.coordinatorEmail || current.coordinatorEmail).trim(),
        hodUserId: (editBranchForm.hodUserId || current.hodUserId).trim(),
        hodName: (editBranchForm.hodName || current.hodName).trim(),
        hodEmail: (editBranchForm.hodEmail || current.hodEmail).trim(),
        isActive: editBranchForm.isActive !== undefined ? editBranchForm.isActive : current.isActive,
        notes: editBranchForm.notes || current.notes,
      };

      await routingService.updateBranchCoordinator(updated);
      setFeedback({
        type: 'success',
        message: `Coordinator for ${updated.branchId} (${updated.branchName}) updated in Cloud Firestore.`,
      });
      setEditingBranchId(null);
      await loadAllDirectories();
    } catch (err) {
      setFeedback({ type: 'error', message: `Failed to save branch coordinator: ${String(err)}` });
    }
  };

  // Facility Routing Handlers
  const startEditFacility = (dept: DepartmentRouting) => {
    setEditingDeptId(dept.departmentId);
    setEditDeptForm({ ...dept });
    setFeedback(null);
  };

  const handleToggleFacilityActive = async (dept: DepartmentRouting) => {
    try {
      const updated: DepartmentRouting = { ...dept, isActive: !dept.isActive };
      await routingService.updateDepartmentRouting(updated);
      setFeedback({
        type: 'success',
        message: `${dept.departmentName} ${updated.isActive ? 'activated' : 'deactivated'} in Firestore.`,
      });
      await loadAllDirectories();
    } catch (err) {
      setFeedback({ type: 'error', message: `Failed to update status: ${String(err)}` });
    }
  };

  const handleSaveFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeptId || !editDeptForm) return;

    try {
      const current = facilityRoutings.find((d) => d.departmentId === editingDeptId);
      if (!current) return;

      const updated: DepartmentRouting = {
        ...current,
        departmentName: editDeptForm.departmentName || current.departmentName,
        coordinatorUserId: (editDeptForm.coordinatorUserId || current.coordinatorUserId).trim(),
        coordinatorName: (editDeptForm.coordinatorName || current.coordinatorName).trim(),
        coordinatorEmail: (editDeptForm.coordinatorEmail || current.coordinatorEmail).trim(),
        hodUserId: (editDeptForm.hodUserId || current.hodUserId).trim(),
        hodName: (editDeptForm.hodName || current.hodName).trim(),
        hodEmail: (editDeptForm.hodEmail || current.hodEmail).trim(),
        isActive: editDeptForm.isActive !== undefined ? editDeptForm.isActive : current.isActive,
        notes: editDeptForm.notes || current.notes,
      };

      await routingService.updateDepartmentRouting(updated);
      setFeedback({
        type: 'success',
        message: `Routing for ${updated.departmentName} updated in Cloud Firestore.`,
      });
      setEditingDeptId(null);
      await loadAllDirectories();
    } catch (err) {
      setFeedback({ type: 'error', message: `Failed to save changes: ${String(err)}` });
    }
  };

  // Add Custom Campus Block Handler
  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocationName.trim()) return;

    const id = `loc-${Date.now()}`;
    const newBlock: CampusBlock = {
      id,
      name: newLocationName.trim(),
      category: newLocationCategory,
      hasFloors: newLocationHasFloors,
      isCustom: true,
    };

    try {
      await routingService.addCampusBlock(newBlock);
      setFeedback({
        type: 'success',
        message: `Campus location "${newBlock.name}" added and synced to Firestore.`,
      });
      setNewLocationName('');
      await loadAllDirectories();
    } catch (err) {
      setFeedback({ type: 'error', message: `Failed to add location: ${String(err)}` });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
              <span>Campus Care Administration</span>
              <span aria-hidden="true">·</span>
              <span>Cloud Firestore Directory</span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Department Coordinators & Campus Routing Directory
            </h1>
            <p className="text-xs text-slate-600 mt-1 max-w-3xl">
              Configurable administrative directory for department coordinators across all 8 departments (Sanitary / Maintenance, ECE, AIML, CSE, CSDS, CSML, ISE, Other), campus facilities, and physical inspection locations.
            </p>
          </div>
          <button
            onClick={loadAllDirectories}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Reload Directory</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-4 p-3 rounded text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Directory Navigation Tabs */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-200 overflow-x-auto">
          <button
            onClick={() => {
              setActiveTab('branches');
              setEditingBranchId(null);
              setEditingDeptId(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'branches'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Branch Coordinators ({branchCoordinators.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('facilities');
              setEditingBranchId(null);
              setEditingDeptId(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'facilities'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Facilities & Operations Services ({facilityRoutings.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('locations');
              setEditingBranchId(null);
              setEditingDeptId(null);
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'locations'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Campus Blocks Directory ({CAMPUS_ACADEMIC_BLOCKS.length + CAMPUS_OTHER_FACILITIES.length + customBlocks.length})</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Branch-Specific Department Coordinators (Requirement 1) */}
      {activeTab === 'branches' && (
        <div className="space-y-4">
          <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-lg text-xs text-blue-900">
            <h2 className="font-bold flex items-center gap-1.5 text-blue-950 mb-1">
              <GraduationCap className="w-4 h-4 text-blue-700" />
              Department Coordinator Directory (Supported: ECE, CSML, AIML, CSE, ISE, CSDS)
            </h2>
            <p>
              Each academic engineering branch has its own coordinator mapping stored in Cloud Firestore. Academic complaints route to the coordinator corresponding to the relevant branch. Administrators can edit, activate, deactivate, or replace staff.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {branchCoordinators.map((bc) => {
              const isEditing = editingBranchId === bc.branchId;

              return (
                <div
                  key={bc.branchId}
                  className={`bg-white border rounded-lg p-5 transition-all ${
                    bc.isActive ? 'border-slate-200' : 'border-slate-200 bg-slate-50/50 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                        {bc.branchId}
                      </span>
                      <h3 className="text-xs font-bold text-slate-900">{bc.branchName}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          bc.isActive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-200 text-slate-600 border-slate-300'
                        }`}
                      >
                        {bc.isActive ? 'Active' : 'Deactivated'}
                      </span>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => handleToggleBranchActive(bc)}
                          title={bc.isActive ? 'Deactivate Coordinator' : 'Activate Coordinator'}
                          className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <form onSubmit={handleSaveBranch} className="space-y-3 pt-1">
                      <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-2.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 block">
                          Coordinator Details
                        </span>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Coordinator User ID</label>
                          <input
                            type="text"
                            required
                            value={editBranchForm.coordinatorUserId || ''}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, coordinatorUserId: e.target.value })}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Display Name / Title</label>
                          <input
                            type="text"
                            required
                            value={editBranchForm.coordinatorName || ''}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, coordinatorName: e.target.value })}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Verified Institutional Email</label>
                          <input
                            type="email"
                            required
                            value={editBranchForm.coordinatorEmail || ''}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, coordinatorEmail: e.target.value })}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                          />
                        </div>
                      </div>

                      <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-2.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 block">
                          Supervising Department HOD
                        </span>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">HOD User ID</label>
                          <input
                            type="text"
                            required
                            value={editBranchForm.hodUserId || ''}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, hodUserId: e.target.value })}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">HOD Name / Designation</label>
                          <input
                            type="text"
                            required
                            value={editBranchForm.hodName || ''}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, hodName: e.target.value })}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">HOD Institutional Email</label>
                          <input
                            type="email"
                            required
                            value={editBranchForm.hodEmail || ''}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, hodEmail: e.target.value })}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <label className="text-xs text-slate-700 flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editBranchForm.isActive !== false}
                            onChange={(e) => setEditBranchForm({ ...editBranchForm, isActive: e.target.checked })}
                            className="rounded text-slate-900 focus:ring-slate-900"
                          />
                          <span>Active Coordinator</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingBranchId(null)}
                            className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                            <span>Save to Firestore</span>
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="p-3 bg-slate-50 rounded border border-slate-200">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase block">Department Coordinator</span>
                        <p className="font-semibold text-slate-900">{bc.coordinatorName}</p>
                        <p className="text-slate-600 font-mono text-[11px]">{bc.coordinatorEmail}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">ID: {bc.coordinatorUserId}</p>
                      </div>

                      <div className="p-3 bg-slate-50 rounded border border-slate-200">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase block">Supervising HOD</span>
                        <p className="font-semibold text-slate-900">{bc.hodName}</p>
                        <p className="text-slate-600 font-mono text-[11px]">{bc.hodEmail}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">ID: {bc.hodUserId}</p>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-500">{bc.notes}</span>
                        <button
                          onClick={() => startEditBranch(bc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Configure Staff</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Facilities & Operations Services (Requirement 4) */}
      {activeTab === 'facilities' && (
        <div className="space-y-4">
          <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-lg text-xs text-emerald-950">
            <h2 className="font-bold flex items-center gap-1.5 text-emerald-950 mb-1">
              <Shield className="w-4 h-4 text-emerald-700" />
              Facility Operations & Campus Services Directory
            </h2>
            <p>
              Facility complaints (sanitation, hostel, sports complex, canteen, civil repairs) are routed directly to dedicated operational coordinators instead of academic branch heads.
            </p>
          </div>

          <div className="space-y-4">
            {facilityRoutings.map((dept) => {
              const isEditing = editingDeptId === dept.departmentId;
              const isSanitation = dept.serviceCategory === 'cleanliness_hygiene';

              return (
                <div
                  key={dept.departmentId}
                  className={`bg-white border rounded-lg p-5 transition-all ${
                    isSanitation ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">[{dept.departmentId}]</span>
                        <h3 className="text-sm font-bold text-slate-900">{dept.departmentName}</h3>
                        {isSanitation && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            Sanitation Operations
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{dept.notes}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium border ${
                          dept.isActive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {dept.isActive ? 'Active Routing' : 'Deactivated'}
                      </span>
                      {!isEditing && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleFacilityActive(dept)}
                            title={dept.isActive ? 'Deactivate Routing' : 'Activate Routing'}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => startEditFacility(dept)}
                            className="px-3 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 transition-colors cursor-pointer"
                          >
                            Configure Staff
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <form onSubmit={handleSaveFacility} className="space-y-4 pt-1">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 bg-slate-50 rounded border border-slate-200 space-y-3">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-800 block">
                            Assigned Coordinator
                          </span>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Coordinator User ID</label>
                            <input
                              type="text"
                              required
                              value={editDeptForm.coordinatorUserId || ''}
                              onChange={(e) => setEditDeptForm({ ...editDeptForm, coordinatorUserId: e.target.value })}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Coordinator Role Title / Name</label>
                            <input
                              type="text"
                              required
                              value={editDeptForm.coordinatorName || ''}
                              onChange={(e) => setEditDeptForm({ ...editDeptForm, coordinatorName: e.target.value })}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Coordinator Institutional Email</label>
                            <input
                              type="email"
                              required
                              value={editDeptForm.coordinatorEmail || ''}
                              onChange={(e) => setEditDeptForm({ ...editDeptForm, coordinatorEmail: e.target.value })}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                            />
                          </div>
                        </div>

                        <div className="p-3.5 bg-slate-50 rounded border border-slate-200 space-y-3">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-800 block">
                            Supervising HOD / Officer
                          </span>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">HOD User ID</label>
                            <input
                              type="text"
                              required
                              value={editDeptForm.hodUserId || ''}
                              onChange={(e) => setEditDeptForm({ ...editDeptForm, hodUserId: e.target.value })}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Supervising Officer Designation / Name</label>
                            <input
                              type="text"
                              required
                              value={editDeptForm.hodName || ''}
                              onChange={(e) => setEditDeptForm({ ...editDeptForm, hodName: e.target.value })}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">HOD Institutional Email</label>
                            <input
                              type="email"
                              required
                              value={editDeptForm.hodEmail || ''}
                              onChange={(e) => setEditDeptForm({ ...editDeptForm, hodEmail: e.target.value })}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900 font-mono"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <label className="text-xs text-slate-700 flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editDeptForm.isActive !== false}
                            onChange={(e) => setEditDeptForm({ ...editDeptForm, isActive: e.target.checked })}
                            className="rounded text-slate-900 focus:ring-slate-900"
                          />
                          <span>Active in Automated Grievance Dispatch</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingDeptId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save to Firestore</span>
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3.5 bg-slate-50/70 rounded border border-slate-200">
                        <span className="text-[11px] font-semibold uppercase text-slate-500 block mb-1">
                          Assigned Coordinator
                        </span>
                        <p className="font-semibold text-slate-900">{dept.coordinatorName}</p>
                        <p className="text-slate-600 font-mono text-[11px]">{dept.coordinatorEmail}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-1">ID: {dept.coordinatorUserId}</p>
                      </div>

                      <div className="p-3.5 bg-slate-50/70 rounded border border-slate-200">
                        <span className="text-[11px] font-semibold uppercase text-slate-500 block mb-1">
                          Supervising HOD
                        </span>
                        <p className="font-semibold text-slate-900">{dept.hodName}</p>
                        <p className="text-slate-600 font-mono text-[11px]">{dept.hodEmail}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-1">ID: {dept.hodUserId}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Campus Blocks & Facilities Directory (Requirement 3) */}
      {activeTab === 'locations' && (
        <div className="space-y-6">
          <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-lg text-xs text-amber-950">
            <h2 className="font-bold flex items-center gap-1.5 text-amber-950 mb-1">
              <Building2 className="w-4 h-4 text-amber-700" />
              Campus Block & Physical Facilities Directory
            </h2>
            <p>
              Standard CMRIT campus locations organized by Academic Blocks and Other Facilities. Administrators can register new campus locations below to make them available in the grievance form.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Academic Blocks */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <Building2 className="w-4 h-4 text-slate-600" />
                Academic Blocks (Standard Multistory)
              </h3>
              <ul className="divide-y divide-slate-100 text-xs">
                {CAMPUS_ACADEMIC_BLOCKS.map((block) => (
                  <li key={block} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-slate-900">{block}</span>
                    <span className="text-[11px] text-slate-500 font-mono">Floors: Basement to 4th</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Other Facilities */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <MapPin className="w-4 h-4 text-slate-600" />
                Other Facilities & Grounds
              </h3>
              <ul className="divide-y divide-slate-100 text-xs">
                {CAMPUS_OTHER_FACILITIES.map((facility) => (
                  <li key={facility} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-slate-900">{facility}</span>
                    <span className="text-[11px] text-slate-500">
                      {facility.includes('Hostel') ? 'Floors: Ground to 4th' : 'Floor: Optional / Non-multistory'}
                    </span>
                  </li>
                ))}
                {customBlocks.map((cb) => (
                  <li key={cb.id} className="py-2.5 flex items-center justify-between">
                    <span className="font-medium text-slate-900 flex items-center gap-1.5">
                      {cb.name}
                      <span className="text-[10px] font-semibold bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200">
                        Admin Added
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {cb.hasFloors ? 'Multiple floors' : 'Floor optional'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Add New Campus Location Form */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-indigo-600" />
              Configure Additional Campus Location (Admin Tool)
            </h3>
            <form onSubmit={handleAddLocation} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Location Name * (e.g. Innovation Center, Central Workshop)
                </label>
                <input
                  type="text"
                  required
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  placeholder="e.g. Mechanical Workshop Annex, Indoor Badminton Arena"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Facility Category</label>
                <select
                  value={newLocationCategory}
                  onChange={(e) => setNewLocationCategory(e.target.value as any)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-900"
                >
                  <option value="academic">Academic Block</option>
                  <option value="facility">Campus Facility</option>
                  <option value="other">Other Grounds</option>
                </select>
              </div>

              <div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register Location</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
