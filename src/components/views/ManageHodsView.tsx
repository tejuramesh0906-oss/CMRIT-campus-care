/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Mail,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Send,
  Building2,
  Info,
  X,
  Search,
} from 'lucide-react';
import { HodAccount, StudentBranch, UserProfile } from '../../types/index.ts';
import { userService } from '../../services/userService.ts';
import { SUPPORTED_BRANCHES, BRANCH_METADATA } from '../../core/validation.ts';

interface ManageHodsViewProps {
  currentUser: UserProfile;
}

export const ManageHodsView: React.FC<ManageHodsViewProps> = ({ currentUser }) => {
  const [hods, setHods] = useState<HodAccount[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingHod, setEditingHod] = useState<HodAccount | null>(null);

  // Form states for Add / Edit
  const [formData, setFormData] = useState<{
    name: string;
    email: string;
    branch: StudentBranch;
  }>({
    name: '',
    email: '',
    branch: 'CSE',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  // Toast / feedback message
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  const loadHods = () => {
    setHods(userService.getHods());
  };

  useEffect(() => {
    loadHods();
  }, []);

  const showToast = (type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const handleOpenAdd = () => {
    setFormData({
      name: '',
      email: '',
      branch: 'CSE',
    });
    setFormError(null);
    setShowAddModal(true);
  };

  const handleOpenEdit = (hod: HodAccount) => {
    setEditingHod(hod);
    setFormData({
      name: hod.name,
      email: hod.email,
      branch: hod.branch,
    });
    setFormError(null);
  };

  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormLoading(true);

    const res = await userService.addHod({
      name: formData.name,
      email: formData.email,
      branch: formData.branch,
      actor: currentUser,
    });

    setFormLoading(false);
    if (res.success) {
      loadHods();
      setShowAddModal(false);
      showToast('success', `HOD account provisioned for ${res.hod?.name} (${res.hod?.branch}).`);
    } else {
      setFormError(res.error || 'Failed to add HOD account.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHod) return;

    setFormError(null);
    setFormLoading(true);

    const res = await userService.updateHod({
      id: editingHod.id,
      name: formData.name,
      email: formData.email,
      branch: formData.branch,
      actor: currentUser,
    });

    setFormLoading(false);
    if (res.success) {
      loadHods();
      setEditingHod(null);
      showToast('success', `Updated HOD details for ${res.hod?.name}.`);
    } else {
      setFormError(res.error || 'Failed to update HOD account.');
    }
  };

  const handleToggleStatus = async (hod: HodAccount) => {
    const nextStatus = hod.status === 'active' ? 'deactivated' : 'active';
    const confirmPrompt =
      nextStatus === 'deactivated'
        ? `Are you sure you want to deactivate HOD account for ${hod.name} (${hod.branch})? They will lose dashboard access immediately.`
        : `Re-activate HOD account for ${hod.name} (${hod.branch})?`;

    if (!window.confirm(confirmPrompt)) return;

    const res = await userService.setHodStatus({
      id: hod.id,
      status: nextStatus,
      actor: currentUser,
    });

    if (res.success) {
      loadHods();
      showToast('success', `HOD ${hod.name} is now ${nextStatus}.`);
    } else {
      showToast('error', res.error || 'Failed to update HOD status.');
    }
  };

  const handleRevoke = async (hod: HodAccount) => {
    const confirmPrompt = `REVOKE HOD ACCESS: This will permanently remove ${hod.name} as HOD of ${hod.branch}. Confirm revocation?`;
    if (!window.confirm(confirmPrompt)) return;

    const res = await userService.revokeHod({
      id: hod.id,
      actor: currentUser,
    });

    if (res.success) {
      loadHods();
      showToast('info', `HOD access for ${hod.email} has been completely revoked.`);
    } else {
      showToast('error', res.error || 'Failed to revoke HOD access.');
    }
  };

  const handleSendInstructions = async (hod: HodAccount) => {
    const res = await userService.sendHodSetupInstructions(hod.email, currentUser);
    if (res.success) {
      showToast('success', res.message);
    }
  };

  const filteredHods = hods.filter((h) => {
    const matchesSearch =
      h.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.branch.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesBranch = filterBranch === 'all' || h.branch === filterBranch;
    return matchesSearch && matchesBranch;
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 rounded-lg border text-xs font-semibold flex items-center justify-between shadow-md transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700 ml-3"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-teal-700" />
            <h1 className="text-xl font-bold text-slate-900">Manage HOD Accounts</h1>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
              Admin Exclusive
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Provision, manage, and audit Department Heads for all 6 CMRIT engineering branches.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span>Add New HOD Account</span>
        </button>
      </div>

      {/* Complainant Privacy & Governance Advisory */}
      <div className="p-4 bg-teal-50/70 border border-teal-200 rounded-lg flex items-start gap-3 text-xs text-teal-950">
        <Shield className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-bold block text-teal-900">
            Complainant Privacy & Institutional Access Rule
          </span>
          <p className="text-teal-900/90 leading-relaxed">
            Public self-registration for Department Heads is strictly disabled. Department Heads receive
            visibility into aggregated department volume, resolution rates, and overdue escalations for their
            designated branch only. In accordance with campus student care policies, anonymous student
            complainant identities are protected and never displayed in the HOD portal.
          </p>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, email, or branch..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 text-slate-900 min-h-[40px]"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600 shrink-0">Filter Branch:</label>
          <select
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value)}
            className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 min-h-[40px]"
          >
            <option value="all">All Branches ({SUPPORTED_BRANCHES.length})</option>
            {SUPPORTED_BRANCHES.map((b) => (
              <option key={b} value={b}>
                {b} — {BRANCH_METADATA[b].name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* HOD Accounts Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Department Head</th>
                <th className="py-3 px-4">Official Email</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Provisioned By</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHods.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No HOD accounts matched your search criteria.
                  </td>
                </tr>
              ) : (
                filteredHods.map((hod) => {
                  const meta = BRANCH_METADATA[hod.branch];
                  const isActive = hod.status === 'active';

                  return (
                    <tr key={hod.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Branch Column */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-900 text-white">
                            {hod.branch}
                          </span>
                          <span className="text-[11px] text-slate-500 hidden md:inline truncate max-w-[120px]">
                            {meta?.name.split('&')[0]}
                          </span>
                        </div>
                      </td>

                      {/* Name Column */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{hod.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">UID: {hod.uid}</div>
                      </td>

                      {/* Email Column */}
                      <td className="py-3.5 px-4 font-mono text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{hod.email}</span>
                        </div>
                      </td>

                      {/* Status Column */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </td>

                      {/* Assigned By Column */}
                      <td className="py-3.5 px-4 text-slate-600">
                        <div>{hod.assignedBy || 'Administrator'}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(hod.updatedAt || hod.createdAt).toLocaleDateString()}
                        </div>
                      </td>

                      {/* Actions Column */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Send Instructions Link */}
                          <button
                            onClick={() => handleSendInstructions(hod)}
                            title="Dispatch Account Setup / Password Reset Instructions"
                            className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-teal-50 rounded transition-colors cursor-pointer"
                            aria-label={`Send setup instructions to ${hod.name}`}
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit Details */}
                          <button
                            onClick={() => handleOpenEdit(hod)}
                            title="Update HOD Details"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                            aria-label={`Edit ${hod.name}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Toggle Active / Deactivate */}
                          <button
                            onClick={() => handleToggleStatus(hod)}
                            title={isActive ? 'Deactivate Account' : 'Activate Account'}
                            className={`p-1.5 rounded transition-colors cursor-pointer ${
                              isActive
                                ? 'text-amber-700 hover:bg-amber-50'
                                : 'text-emerald-700 hover:bg-emerald-50'
                            }`}
                            aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${hod.name}`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>

                          {/* Revoke */}
                          <button
                            onClick={() => handleRevoke(hod)}
                            title="Permanently Revoke HOD Access"
                            className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                            aria-label={`Revoke access for ${hod.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add HOD Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-hod-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs"
        >
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-400" />
                <h2 id="add-hod-title" className="text-sm font-bold">
                  Provision New HOD Account
                </h2>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdd} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Dr. Ramesh Kumar"
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Institutional College Email (@cmrit.ac.in) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="e.g. hod.cse@cmrit.ac.in"
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 min-h-[40px]"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Must be an official CMRIT domain address ending in @cmrit.ac.in.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Engineering Branch Assignment <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.branch}
                  onChange={(e) =>
                    setFormData({ ...formData, branch: e.target.value as StudentBranch })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 min-h-[40px]"
                >
                  {SUPPORTED_BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b} — {BRANCH_METADATA[b].name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-1">
                <span className="font-semibold text-slate-800 block">Security Provisioning Details</span>
                <p>
                  The account will be provisioned with role <span className="font-semibold">HOD</span>, bound
                  to branch <span className="font-semibold">{formData.branch}</span>, and granted access to
                  department aggregates. Student identities remain confidential.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 min-h-[40px]"
                >
                  {formLoading ? 'Provisioning...' : 'Provision HOD Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit HOD Modal */}
      {editingHod && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-hod-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs"
        >
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-teal-400" />
                <h2 id="edit-hod-title" className="text-sm font-bold">
                  Update HOD Details: {editingHod.name}
                </h2>
              </div>
              <button
                onClick={() => setEditingHod(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Email (@cmrit.ac.in)
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 min-h-[40px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Branch
                </label>
                <select
                  value={formData.branch}
                  onChange={(e) =>
                    setFormData({ ...formData, branch: e.target.value as StudentBranch })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 min-h-[40px]"
                >
                  {SUPPORTED_BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b} — {BRANCH_METADATA[b].name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingHod(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors min-h-[40px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 min-h-[40px]"
                >
                  {formLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
