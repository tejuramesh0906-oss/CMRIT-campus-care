/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Plus,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
  Trash2,
} from 'lucide-react';
import { CampusBlock } from '../../types/index.ts';
import { routingService } from '../../services/routingService.ts';
import {
  CAMPUS_ACADEMIC_BLOCKS,
  CAMPUS_OTHER_FACILITIES,
  CAMPUS_FLOORS,
  doesFacilityHaveFloors,
} from '../../core/validation.ts';

export const CampusLocationsView: React.FC = () => {
  const [customBlocks, setCustomBlocks] = useState<CampusBlock[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationCategory, setNewLocationCategory] = useState<'academic' | 'facility' | 'other'>('facility');
  const [newLocationHasFloors, setNewLocationHasFloors] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadLocations = async () => {
    setIsLoading(true);
    try {
      const list = await routingService.getCampusBlocks();
      setCustomBlocks(list);
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to load custom campus locations.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
  }, []);

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocationName.trim()) {
      setFeedback({ type: 'error', message: 'Facility or location name is required.' });
      return;
    }

    try {
      await routingService.addCampusBlock({
        id: `blk-${Date.now().toString(36)}`,
        name: newLocationName.trim(),
        category: newLocationCategory,
        hasFloors: newLocationHasFloors,
      });
      setFeedback({
        type: 'success',
        message: `Added "${newLocationName.trim()}" to official campus locations directory.`,
      });
      setNewLocationName('');
      loadLocations();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to add location.',
      });
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Campus Locations & Facilities</h1>
            <p className="text-sm text-slate-500 mt-1">
              Configure campus academic blocks, residential hostels, athletic facilities, and floor specifications.
            </p>
          </div>
          <button
            onClick={loadLocations}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md border border-slate-200 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Directory</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-md flex items-start gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <span className="font-semibold block">
              {feedback.type === 'success' ? 'Success' : 'Error'}
            </span>
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 text-xs font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Campus Blocks Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Core Institutional Blocks */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center justify-between">
              <span>Standard Campus Blocks & Facilities</span>
              <span className="text-xs font-normal text-slate-500 font-mono">
                8 Core Institutional Units
              </span>
            </h2>

            <div className="divide-y divide-slate-100">
              {/* Academic Blocks */}
              <div className="py-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2">
                  Academic Blocks (Basement to 4th Floor)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CAMPUS_ACADEMIC_BLOCKS.map((blk) => (
                    <div
                      key={blk}
                      className="p-3 bg-slate-50 border border-slate-200/80 rounded-md flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-600" />
                        <span className="text-sm font-semibold text-slate-900">{blk}</span>
                      </div>
                      <span className="text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 font-medium">
                        6 Floors Active
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Special Facilities & Other Locations */}
              <div className="py-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2">
                  Campus Facilities & Other Complexes
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CAMPUS_OTHER_FACILITIES.map((fac) => (
                    <div
                      key={fac}
                      className="p-3 bg-slate-50 border border-slate-200/80 rounded-md flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-slate-600" />
                        <span className="text-sm font-semibold text-slate-900">{fac}</span>
                      </div>
                      <span className="text-[11px] text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                        {doesFacilityHaveFloors(fac) ? 'Multi-Floor' : 'Ground Level'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Custom Administrator-Added Locations */}
              {customBlocks.length > 0 && (
                <div className="py-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2">
                    Custom Campus Locations ({customBlocks.length})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {customBlocks.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 bg-slate-50 border border-slate-200/80 rounded-md flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-600" />
                          <span className="text-sm font-semibold text-slate-900">{c.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 capitalize">
                          {c.category}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Add New Campus Location */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
              Add Campus Facility
            </h2>
            <p className="text-xs text-slate-500">
              Register newly commissioned labs, seminar complexes, or outdoor facilities for complaint routing.
            </p>

            <form onSubmit={handleAddLocation} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Location / Facility Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Auditorium Annex or Central Workshop"
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Facility Classification
                </label>
                <select
                  value={newLocationCategory}
                  onChange={(e) => setNewLocationCategory(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="academic">Academic & Department Facility</option>
                  <option value="facility">General Campus Facility</option>
                  <option value="other">Outdoor / Common Area</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="hasFloors"
                  checked={newLocationHasFloors}
                  onChange={(e) => setNewLocationHasFloors(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="hasFloors" className="text-xs text-slate-700 cursor-pointer">
                  Requires floor specification (Multi-floor building)
                </label>
              </div>

              <button
                type="submit"
                className="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2 px-4 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Campus Location</span>
              </button>
            </form>
          </div>

          {/* Standard Floors Reference */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-500">
              Standard Floor Catalog
            </h2>
            <div className="space-y-1.5">
              {CAMPUS_FLOORS.map((f) => (
                <div
                  key={f}
                  className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0"
                >
                  <span className="text-slate-700 font-medium">{f}</span>
                  <span className="text-slate-400 font-mono text-[10px]">Indexed</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
