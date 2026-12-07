/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDocs, setDoc, collection } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  DepartmentRouting,
  BranchCoordinator,
  CampusBlock,
  ComplaintCategory,
  ComplaintDepartment,
  StudentBranch,
} from '../types/index.ts';
import { appLogger } from '../core/logger.ts';
import { BRANCH_METADATA, isValidComplaintDepartment } from '../core/validation.ts';

/**
 * 1. Default Branch-Specific Department Coordinators
 * Each of the 6 engineering branches has its own dedicated coordinator mapping.
 * Stored and synchronized with Cloud Firestore collection: /branch_coordinators/{branchId}
 */
export const DEFAULT_BRANCH_COORDINATORS: BranchCoordinator[] = [
  {
    id: 'coord-branch-ECE',
    branchId: 'ECE',
    branchName: BRANCH_METADATA.ECE.name,
    coordinatorUserId: 'staff-coord-ece-01',
    coordinatorName: 'Prof. Ramesh Kumar',
    coordinatorEmail: 'coord.ece@cmrit.ac.in',
    hodUserId: 'staff-ece-hod-01',
    hodName: `${BRANCH_METADATA.ECE.departmentHead} (HOD ECE)`,
    hodEmail: 'hod.ece@cmrit.ac.in',
    isActive: true,
    notes: 'Handles ECE academic curriculum, semiconductor lab issues, DSO equipment, and student faculty liaison.',
  },
  {
    id: 'coord-branch-CSML',
    branchId: 'CSML',
    branchName: BRANCH_METADATA.CSML.name,
    coordinatorUserId: 'staff-coord-csml-01',
    coordinatorName: 'Prof. Shilpa M.',
    coordinatorEmail: 'coord.csml@cmrit.ac.in',
    hodUserId: 'staff-csml-hod-01',
    hodName: `${BRANCH_METADATA.CSML.departmentHead} (HOD CSML)`,
    hodEmail: 'hod.csml@cmrit.ac.in',
    isActive: true,
    notes: 'Handles CSML classroom learning, machine learning lab clusters, datasets, and departmental liaison.',
  },
  {
    id: 'coord-branch-AIML',
    branchId: 'AIML',
    branchName: BRANCH_METADATA.AIML.name,
    coordinatorUserId: 'staff-coord-aiml-01',
    coordinatorName: 'Prof. Harish B.',
    coordinatorEmail: 'coord.aiml@cmrit.ac.in',
    hodUserId: 'staff-aiml-hod-01',
    hodName: `${BRANCH_METADATA.AIML.departmentHead} (HOD AIML)`,
    hodEmail: 'hod.aiml@cmrit.ac.in',
    isActive: true,
    notes: 'Handles AIML academic complaints, CUDA lab workstations, AI lab servers, and department academic affairs.',
  },
  {
    id: 'coord-branch-CSE',
    branchId: 'CSE',
    branchName: BRANCH_METADATA.CSE.name,
    coordinatorUserId: 'staff-coord-cse-01',
    coordinatorName: 'Prof. Kavitha S.',
    coordinatorEmail: 'coord.cse@cmrit.ac.in',
    hodUserId: 'staff-cse-hod-01',
    hodName: `${BRANCH_METADATA.CSE.departmentHead} (HOD CSE)`,
    hodEmail: 'hod.cse@cmrit.ac.in',
    isActive: true,
    notes: 'Handles CSE curriculum matters, coding lab infrastructure, projector/network connectivity, and faculty liaison.',
  },
  {
    id: 'coord-branch-ISE',
    branchId: 'ISE',
    branchName: BRANCH_METADATA.ISE.name,
    coordinatorUserId: 'staff-coord-ise-01',
    coordinatorName: 'Prof. Deepa N.',
    coordinatorEmail: 'coord.ise@cmrit.ac.in',
    hodUserId: 'staff-ise-hod-01',
    hodName: `${BRANCH_METADATA.ISE.departmentHead} (HOD ISE)`,
    hodEmail: 'hod.ise@cmrit.ac.in',
    isActive: true,
    notes: 'Handles ISE academic scheduling, information science lab suites, syllabus concerns, and student coordination.',
  },
  {
    id: 'coord-branch-CSDS',
    branchId: 'CSDS',
    branchName: BRANCH_METADATA.CSDS.name,
    coordinatorUserId: 'staff-coord-csds-01',
    coordinatorName: 'Prof. Anand V.',
    coordinatorEmail: 'coord.csds@cmrit.ac.in',
    hodUserId: 'staff-csds-hod-01',
    hodName: `${BRANCH_METADATA.CSDS.departmentHead} (HOD CSDS)`,
    hodEmail: 'hod.csds@cmrit.ac.in',
    isActive: true,
    notes: 'Handles CSDS big data computing platforms, data science analytics labs, and academic affairs.',
  },
];

/**
 * 2. Default Facility & Operations Service Routings
 * Stored in Cloud Firestore collection: /departments/{departmentId}
 */
export const DEFAULT_DEPARTMENT_ROUTINGS: DepartmentRouting[] = [
  {
    departmentId: 'dept-sanitation-ops',
    departmentName: 'CMRIT Housekeeping & Sanitation Operations',
    serviceCategory: 'cleanliness_hygiene',
    coordinatorUserId: 'staff-sanitation-coord-01',
    coordinatorName: 'Campus Sanitation Coordinator',
    coordinatorEmail: 'sanitation.care@cmrit.ac.in',
    hodUserId: 'staff-estate-hod-01',
    hodName: 'Chief Estate Officer / Facilities Head',
    hodEmail: 'estate.officer@cmrit.ac.in',
    isActive: true,
    notes: 'Primary housekeeping, rest room sanitation, pest control, and campus hygiene dispatch.',
  },
  {
    departmentId: 'dept-hostel-facilities',
    departmentName: 'Block E & Campus Hostel Administration',
    serviceCategory: 'hostel_mess',
    coordinatorUserId: 'staff-hostel-coord-01',
    coordinatorName: 'Hostel Chief Warden & Facilities In-Charge',
    coordinatorEmail: 'hostel.warden@cmrit.ac.in',
    hodUserId: 'staff-admin-dean-01',
    hodName: 'Dean of Student Affairs / Facilities Head',
    hodEmail: 'dean.studentaffairs@cmrit.ac.in',
    isActive: true,
    notes: 'Block E hostel premises, residential washrooms, mess hygiene, and student housing facilities.',
  },
  {
    departmentId: 'dept-sports-facilities',
    departmentName: 'Sports Complex & Physical Education Office',
    serviceCategory: 'sports_facilities',
    coordinatorUserId: 'staff-sports-coord-01',
    coordinatorName: 'Sports Complex & Athletics Coordinator',
    coordinatorEmail: 'sports.coord@cmrit.ac.in',
    hodUserId: 'staff-admin-dean-01',
    hodName: 'Director of Physical Education & Student Welfare',
    hodEmail: 'sports.director@cmrit.ac.in',
    isActive: true,
    notes: 'Sports complex, indoor arena, courts, gym fitness facilities, and athletic grounds maintenance.',
  },
  {
    departmentId: 'dept-canteen-facilities',
    departmentName: 'Canteen Complex & Food Services Management',
    serviceCategory: 'canteen_facilities',
    coordinatorUserId: 'staff-canteen-coord-01',
    coordinatorName: 'Canteen & Food Safety Supervisor',
    coordinatorEmail: 'canteen.supervisor@cmrit.ac.in',
    hodUserId: 'staff-estate-hod-01',
    hodName: 'Chief Estate Officer / Food Safety Head',
    hodEmail: 'estate.officer@cmrit.ac.in',
    isActive: true,
    notes: 'Canteen dining halls, wash basins, food hygiene, caterer oversight, and seating facilities.',
  },
  {
    departmentId: 'dept-infrastructure-civil',
    departmentName: 'Estate & Civil Maintenance Office',
    serviceCategory: 'infrastructure',
    coordinatorUserId: 'staff-civil-coord-01',
    coordinatorName: 'Civil Works Supervisor',
    coordinatorEmail: 'civil.maintenance@cmrit.ac.in',
    hodUserId: 'staff-estate-hod-01',
    hodName: 'Chief Estate Officer',
    hodEmail: 'estate.officer@cmrit.ac.in',
    isActive: true,
    notes: 'Structural repairs, carpentry, classroom fittings, masonry, plumbing fixtures.',
  },
  {
    departmentId: 'dept-academic-labs',
    departmentName: 'Central Academic Computing & Lab Equipment Cell',
    serviceCategory: 'lab_equipment',
    coordinatorUserId: 'cmrit-sample-teacher-01',
    coordinatorName: 'Central Lab Operations Coordinator',
    coordinatorEmail: 'labs.central@cmrit.ac.in',
    hodUserId: 'staff-cse-hod-01',
    hodName: 'Dean of Academics & Central Labs',
    hodEmail: 'dean.academics@cmrit.ac.in',
    isActive: true,
    notes: 'Campus-wide server infrastructure, high-performance computing, and central lab maintenance.',
  },
  {
    departmentId: 'dept-transport-cell',
    departmentName: 'Campus Transport & Logistics Cell',
    serviceCategory: 'transport',
    coordinatorUserId: 'staff-transport-coord-01',
    coordinatorName: 'Transport Operations In-Charge',
    coordinatorEmail: 'transport.office@cmrit.ac.in',
    hodUserId: 'staff-admin-dean-01',
    hodName: 'Dean of Student Affairs',
    hodEmail: 'dean.studentaffairs@cmrit.ac.in',
    isActive: true,
    notes: 'College bus routes, fleet schedules, driver allocations, transit timings.',
  },
];

export interface ResolvedRouting {
  targetId: string;
  departmentName: string;
  coordinatorUserId: string;
  coordinatorName: string;
  coordinatorEmail: string;
  hodUserId: string;
  hodName: string;
  hodEmail: string;
  routingReason: string;
  routingType: 'branch' | 'facility';
  isBranchCoordinator: boolean;
  branchId?: StudentBranch;
}

class RoutingService {
  private departmentCache: DepartmentRouting[] = [...DEFAULT_DEPARTMENT_ROUTINGS];
  private branchCache: BranchCoordinator[] = [...DEFAULT_BRANCH_COORDINATORS];
  private customBlocksCache: CampusBlock[] = [];
  private isLoaded = false;

  public async getDepartmentRoutings(): Promise<DepartmentRouting[]> {
    try {
      const snap = await getDocs(collection(db, 'departments'));
      if (!snap.empty) {
        const list: DepartmentRouting[] = [];
        snap.forEach((d) => {
          list.push(d.data() as DepartmentRouting);
        });
        this.departmentCache = list;
        return this.departmentCache;
      } else {
        await this.initializeDefaultDirectory();
        return this.departmentCache;
      }
    } catch (err) {
      console.warn('Could not read departments from Firestore, using memory cache:', err);
      return this.departmentCache;
    }
  }

  public async getBranchCoordinators(): Promise<BranchCoordinator[]> {
    try {
      const snap = await getDocs(collection(db, 'branch_coordinators'));
      if (!snap.empty) {
        const list: BranchCoordinator[] = [];
        snap.forEach((d) => {
          list.push(d.data() as BranchCoordinator);
        });
        this.branchCache = list;
        return this.branchCache;
      } else {
        await this.initializeBranchCoordinators();
        return this.branchCache;
      }
    } catch (err) {
      console.warn('Could not read branch_coordinators from Firestore, using memory cache:', err);
      return this.branchCache;
    }
  }

  public async getCoordinatorForBranch(branch: StudentBranch): Promise<BranchCoordinator | undefined> {
    const list = await this.getBranchCoordinators();
    return list.find((b) => b.branchId === branch && b.isActive);
  }

  public async initializeDefaultDirectory() {
    try {
      for (const dept of DEFAULT_DEPARTMENT_ROUTINGS) {
        const payload: Record<string, unknown> = { ...dept };
        for (const [k, v] of Object.entries(payload)) {
          if (v === undefined) delete payload[k];
        }
        await setDoc(doc(db, 'departments', dept.departmentId), payload, { merge: true });
      }
      appLogger.info('ROUTING_SERVICE', 'Initialized default department routing directory in Firestore');
    } catch (err) {
      console.warn('Failed to seed default departments to Firestore:', err);
    }
  }

  public async initializeBranchCoordinators() {
    try {
      for (const bc of DEFAULT_BRANCH_COORDINATORS) {
        const payload: Record<string, unknown> = { ...bc };
        for (const [k, v] of Object.entries(payload)) {
          if (v === undefined) delete payload[k];
        }
        await setDoc(doc(db, 'branch_coordinators', bc.branchId), payload, { merge: true });
      }
      appLogger.info('ROUTING_SERVICE', 'Initialized default branch coordinators in Firestore');
    } catch (err) {
      console.warn('Failed to seed branch coordinators to Firestore:', err);
    }
  }

  /**
   * Intelligently resolves complaint routing by separating:
   * 1. Academic & Lab Complaints -> Branch-Specific Department Coordinator (ECE, CSML, AIML, CSE, ISE, CSDS)
   * 2. Sanitation & Cleanliness -> Housekeeping & Sanitation Operations Coordinator
   * 3. Block E / Hostel Complaints -> Hostel Administration & Chief Warden
   * 4. Sports Complex Complaints -> Sports & Athletics Coordinator
   * 5. Canteen Complex Complaints -> Canteen & Food Safety Supervisor
   * 6. Transport Complaints -> Campus Transport Cell
   * 7. Other Infrastructure -> Estate & Civil Maintenance
   */
  public async resolveRouting(params: {
    category: ComplaintCategory;
    studentBranch: StudentBranch;
    relevantBranch?: StudentBranch;
    selectedDepartment?: ComplaintDepartment | string;
    building?: string;
  }): Promise<ResolvedRouting> {
    const departments = await this.getDepartmentRoutings();
    const branchCoordinators = await this.getBranchCoordinators();

    const targetBranch = params.relevantBranch || params.studentBranch;
    const bld = (params.building || '').trim();

    // Helper: resolve live Primary Coordinator & HOD from userService with static fallback
    const resolveDepartmentLead = async (branchId: StudentBranch) => {
      const staticBranchCoord = branchCoordinators.find((b) => b.branchId === branchId && b.isActive);
      try {
        const { userService } = await import('./userService.ts');
        const livePrimary = userService.getPrimaryCoordinator(branchId);
        const liveHod = userService.getHodByBranch(branchId);

        if (livePrimary || staticBranchCoord) {
          const deptName = BRANCH_METADATA[branchId]?.name || staticBranchCoord?.branchName || branchId;
          return {
            targetId: staticBranchCoord?.id || `coord-branch-${branchId}`,
            departmentName: `${deptName} (${branchId})`,
            coordinatorUserId: livePrimary?.uid || staticBranchCoord!.coordinatorUserId,
            coordinatorName: livePrimary?.name || staticBranchCoord!.coordinatorName,
            coordinatorEmail: livePrimary?.email || staticBranchCoord!.coordinatorEmail,
            hodUserId: liveHod?.uid || staticBranchCoord?.hodUserId || `staff-${branchId.toLowerCase()}-hod-01`,
            hodName: liveHod?.name || staticBranchCoord?.hodName || `${BRANCH_METADATA[branchId]?.departmentHead || branchId} (HOD)`,
            hodEmail: liveHod?.email || staticBranchCoord?.hodEmail || `hod.${branchId.toLowerCase()}@cmrit.ac.in`,
            branchId,
          };
        }
      } catch {
        // Fallback to static directory
      }
      if (!staticBranchCoord) return null;
      return {
        targetId: staticBranchCoord.id,
        departmentName: `${staticBranchCoord.branchName} (${staticBranchCoord.branchId})`,
        coordinatorUserId: staticBranchCoord.coordinatorUserId,
        coordinatorName: staticBranchCoord.coordinatorName,
        coordinatorEmail: staticBranchCoord.coordinatorEmail,
        hodUserId: staticBranchCoord.hodUserId,
        hodName: staticBranchCoord.hodName,
        hodEmail: staticBranchCoord.hodEmail,
        branchId: staticBranchCoord.branchId,
      };
    };

    // RULE 0 (CANONICAL EXPLICIT DEPARTMENT SELECTION):
    // Both Student and Teacher submissions with selectedDepartment route strictly to that department's coordinator.
    if (params.selectedDepartment && isValidComplaintDepartment(params.selectedDepartment)) {
      if (params.selectedDepartment === 'Sanitary / Maintenance') {
        const dept = departments.find((d) => d.departmentId === 'dept-sanitation-ops') || DEFAULT_DEPARTMENT_ROUTINGS[0];
        let liveCoord: { uid: string; name: string; email: string } | undefined;
        try {
          const { userService } = await import('./userService.ts');
          liveCoord = userService.getPrimaryCoordinator('Sanitary / Maintenance');
        } catch {
          // fallback to static dept routing
        }
        return {
          targetId: dept.departmentId,
          departmentName: dept.departmentName,
          coordinatorUserId: liveCoord?.uid || dept.coordinatorUserId,
          coordinatorName: liveCoord?.name || dept.coordinatorName,
          coordinatorEmail: liveCoord?.email || dept.coordinatorEmail,
          hodUserId: dept.hodUserId,
          hodName: dept.hodName,
          hodEmail: dept.hodEmail,
          routingReason: 'Automatically routed to Sanitary / Maintenance Coordinator based on selected department (Sanitary / Maintenance).',
          routingType: 'facility',
          isBranchCoordinator: false,
        };
      }

      if (params.selectedDepartment === 'Other') {
        const dept = departments.find((d) => d.departmentId === 'dept-infrastructure-civil') || DEFAULT_DEPARTMENT_ROUTINGS[4];
        let liveCoord: { uid: string; name: string; email: string } | undefined;
        try {
          const { userService } = await import('./userService.ts');
          liveCoord = userService.getPrimaryCoordinator('Other');
        } catch {
          // fallback to static dept routing
        }
        return {
          targetId: dept.departmentId,
          departmentName: 'Other / Estate & General Maintenance',
          coordinatorUserId: liveCoord?.uid || dept.coordinatorUserId,
          coordinatorName: liveCoord?.name || dept.coordinatorName,
          coordinatorEmail: liveCoord?.email || dept.coordinatorEmail,
          hodUserId: dept.hodUserId,
          hodName: dept.hodName,
          hodEmail: dept.hodEmail,
          routingReason: 'Automatically routed to Other / Estate & General Maintenance Coordinator based on selected department (Other).',
          routingType: 'facility',
          isBranchCoordinator: false,
        };
      }

      const resolvedSelectedBranch = await resolveDepartmentLead(params.selectedDepartment as StudentBranch);
      if (resolvedSelectedBranch) {
        return {
          ...resolvedSelectedBranch,
          routingReason: `Automatically routed to ${resolvedSelectedBranch.branchId} Primary Department Coordinator (${resolvedSelectedBranch.coordinatorName}) based on selected department (${resolvedSelectedBranch.branchId}).`,
          routingType: 'branch',
          isBranchCoordinator: true,
        };
      }
    }

    // RULE 1: Sanitation & Cleanliness ALWAYS routes to Housekeeping & Sanitation Operations
    if (params.category === 'cleanliness_hygiene') {
      const dept = departments.find((d) => d.departmentId === 'dept-sanitation-ops') || DEFAULT_DEPARTMENT_ROUTINGS[0];
      return {
        targetId: dept.departmentId,
        departmentName: dept.departmentName,
        coordinatorUserId: dept.coordinatorUserId,
        coordinatorName: dept.coordinatorName,
        coordinatorEmail: dept.coordinatorEmail,
        hodUserId: dept.hodUserId,
        hodName: dept.hodName,
        hodEmail: dept.hodEmail,
        routingReason: 'Routed to CMRIT Housekeeping & Sanitation Operations based on Sanitation & Cleanliness category.',
        routingType: 'facility',
        isBranchCoordinator: false,
      };
    }

    // RULE 2: Block E — Hostel Block or Hostel Category -> Hostel & Residential Administration
    if (bld === 'Block E — Hostel Block' || params.category === 'hostel_mess') {
      const dept = departments.find((d) => d.departmentId === 'dept-hostel-facilities') || DEFAULT_DEPARTMENT_ROUTINGS[1];
      return {
        targetId: dept.departmentId,
        departmentName: dept.departmentName,
        coordinatorUserId: dept.coordinatorUserId,
        coordinatorName: dept.coordinatorName,
        coordinatorEmail: dept.coordinatorEmail,
        hodUserId: dept.hodUserId,
        hodName: dept.hodName,
        hodEmail: dept.hodEmail,
        routingReason: `Routed to Hostel Administration based on ${bld ? `facility location (${bld})` : 'Hostel & Mess category'}.`,
        routingType: 'facility',
        isBranchCoordinator: false,
      };
    }

    // RULE 3: Sports Complex Location -> Sports & Athletics Coordinator
    if (bld === 'Sports Complex') {
      const dept = departments.find((d) => d.departmentId === 'dept-sports-facilities') || DEFAULT_DEPARTMENT_ROUTINGS[2];
      return {
        targetId: dept.departmentId,
        departmentName: dept.departmentName,
        coordinatorUserId: dept.coordinatorUserId,
        coordinatorName: dept.coordinatorName,
        coordinatorEmail: dept.coordinatorEmail,
        hodUserId: dept.hodUserId,
        hodName: dept.hodName,
        hodEmail: dept.hodEmail,
        routingReason: 'Routed to Sports & Athletics Office based on Sports Complex facility location.',
        routingType: 'facility',
        isBranchCoordinator: false,
      };
    }

    // RULE 4: Canteen Complex Location -> Canteen & Food Safety Supervisor
    if (bld === 'Canteen Complex') {
      const dept = departments.find((d) => d.departmentId === 'dept-canteen-facilities') || DEFAULT_DEPARTMENT_ROUTINGS[3];
      return {
        targetId: dept.departmentId,
        departmentName: dept.departmentName,
        coordinatorUserId: dept.coordinatorUserId,
        coordinatorName: dept.coordinatorName,
        coordinatorEmail: dept.coordinatorEmail,
        hodUserId: dept.hodUserId,
        hodName: dept.hodName,
        hodEmail: dept.hodEmail,
        routingReason: 'Routed to Canteen & Food Safety Supervisor based on Canteen Complex facility location.',
        routingType: 'facility',
        isBranchCoordinator: false,
      };
    }

    // RULE 5: Academic & Lab Equipment -> Branch-Specific Primary Department Coordinator
    if (params.category === 'academic' || params.category === 'lab_equipment') {
      const resolvedDept = await resolveDepartmentLead(targetBranch);
      if (resolvedDept) {
        return {
          ...resolvedDept,
          routingReason: `Routed to ${resolvedDept.branchId} Primary Department Coordinator (${resolvedDept.coordinatorName}) based on academic department.`,
          routingType: 'branch',
          isBranchCoordinator: true,
        };
      }
    }

    // RULE 6: Transport -> Transport & Logistics Cell
    if (params.category === 'transport') {
      const dept = departments.find((d) => d.departmentId === 'dept-transport-cell') || DEFAULT_DEPARTMENT_ROUTINGS[6];
      return {
        targetId: dept.departmentId,
        departmentName: dept.departmentName,
        coordinatorUserId: dept.coordinatorUserId,
        coordinatorName: dept.coordinatorName,
        coordinatorEmail: dept.coordinatorEmail,
        hodUserId: dept.hodUserId,
        hodName: dept.hodName,
        hodEmail: dept.hodEmail,
        routingReason: 'Routed to Campus Transport Cell based on Transport & Bus Services category.',
        routingType: 'facility',
        isBranchCoordinator: false,
      };
    }

    // RULE 7: Automatic Department Coordinator Routing for student/teacher registered department (AIML, CSE, ECE, CSDS, CSML, ISE)
    const resolvedDept = await resolveDepartmentLead(targetBranch);
    if (resolvedDept) {
      return {
        ...resolvedDept,
        routingReason: `Automatically routed to ${resolvedDept.branchId} Primary Department Coordinator (${resolvedDept.coordinatorName}) based on registered department (${targetBranch}).`,
        routingType: 'branch',
        isBranchCoordinator: true,
      };
    }

    // Fallback: Campus Estate & Civil Maintenance Office
    const civilDept = departments.find((d) => d.departmentId === 'dept-infrastructure-civil') || DEFAULT_DEPARTMENT_ROUTINGS[4];
    return {
      targetId: civilDept.departmentId,
      departmentName: civilDept.departmentName,
      coordinatorUserId: civilDept.coordinatorUserId,
      coordinatorName: civilDept.coordinatorName,
      coordinatorEmail: civilDept.coordinatorEmail,
      hodUserId: civilDept.hodUserId,
      hodName: civilDept.hodName,
      hodEmail: civilDept.hodEmail,
      routingReason: `Routed to Estate & Civil Maintenance Office for general campus facility inspection at ${bld || 'campus premises'}.`,
      routingType: 'facility',
      isBranchCoordinator: false,
    };
  }

  /**
   * Backward-compatible helper for legacy callers
   */
  public async getRoutingForCategory(category: string): Promise<DepartmentRouting | undefined> {
    const routings = await this.getDepartmentRoutings();
    const match = routings.find((r) => r.serviceCategory === category && r.isActive);
    if (match) return match;
    if (category === 'cleanliness_hygiene') {
      return routings.find((r) => r.departmentId === 'dept-sanitation-ops');
    }
    return routings[0];
  }

  /**
   * Updates department routing configuration (Admin only)
   */
  public async updateDepartmentRouting(dept: DepartmentRouting): Promise<void> {
    try {
      await setDoc(doc(db, 'departments', dept.departmentId), {
        ...dept,
        updatedAt: new Date().toISOString(),
      });
      const index = this.departmentCache.findIndex((d) => d.departmentId === dept.departmentId);
      if (index >= 0) {
        this.departmentCache[index] = dept;
      } else {
        this.departmentCache.push(dept);
      }
      appLogger.audit('ROUTING_SERVICE', `Admin updated service routing for ${dept.departmentName}`, {
        departmentId: dept.departmentId,
        coordinator: dept.coordinatorName,
        hod: dept.hodName,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `departments/${dept.departmentId}`);
    }
  }

  /**
   * Updates branch coordinator configuration (Admin only)
   */
  public async updateBranchCoordinator(bc: BranchCoordinator): Promise<void> {
    try {
      await setDoc(doc(db, 'branch_coordinators', bc.branchId), {
        ...bc,
        updatedAt: new Date().toISOString(),
      });
      const index = this.branchCache.findIndex((b) => b.branchId === bc.branchId);
      if (index >= 0) {
        this.branchCache[index] = bc;
      } else {
        this.branchCache.push(bc);
      }
      appLogger.audit('ROUTING_SERVICE', `Admin updated coordinator for branch ${bc.branchId}`, {
        branch: bc.branchId,
        coordinator: bc.coordinatorName,
        email: bc.coordinatorEmail,
        active: bc.isActive,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `branch_coordinators/${bc.branchId}`);
    }
  }

  /**
   * Custom campus blocks & facilities configured by administrators
   */
  public async getCampusBlocks(): Promise<CampusBlock[]> {
    try {
      const snap = await getDocs(collection(db, 'campus_locations'));
      if (!snap.empty) {
        const list: CampusBlock[] = [];
        snap.forEach((d) => {
          list.push(d.data() as CampusBlock);
        });
        this.customBlocksCache = list;
      }
    } catch (err) {
      console.warn('Could not read custom campus_locations from Firestore:', err);
    }
    return this.customBlocksCache;
  }

  public async addCampusBlock(block: CampusBlock): Promise<void> {
    try {
      await setDoc(doc(db, 'campus_locations', block.id), block);
      this.customBlocksCache.push(block);
      appLogger.audit('ROUTING_SERVICE', `Admin added custom campus location: ${block.name}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `campus_locations/${block.id}`);
    }
  }
}

export const routingService = new RoutingService();
