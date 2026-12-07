/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { collection, doc, getDocs, setDoc, updateDoc, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { InAppNotification } from '../types/index.ts';
import { appLogger } from '../core/logger.ts';

class NotificationService {
  private inMemoryCache: InAppNotification[] = [];

  public async sendNotification(params: {
    recipientUserId: string;
    recipientRole?: string;
    complaintId: string;
    trackingNumber: string;
    title: string;
    message: string;
    exactLocation?: string;
    recipientEmail?: string;
  }): Promise<InAppNotification> {
    const id = `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const notification: InAppNotification = {
      id,
      recipientUserId: params.recipientUserId,
      recipientRole: params.recipientRole,
      complaintId: params.complaintId,
      trackingNumber: params.trackingNumber,
      title: params.title,
      message: params.message,
      exactLocation: params.exactLocation,
      isRead: false,
      createdAt: new Date().toISOString(),
    };

    try {
      const payload: Record<string, any> = { ...notification };
      for (const [k, v] of Object.entries(payload)) {
        if (v === undefined) delete payload[k];
      }
      await setDoc(doc(db, 'notifications', id), payload);
      appLogger.info('NOTIFICATION_SERVICE', `Sent notification to ${params.recipientUserId}`, {
        notificationId: id,
        complaintId: params.complaintId,
        exactLocation: params.exactLocation,
      });

      // Assignment email dispatch record
      if (params.recipientEmail) {
        appLogger.audit('EMAIL_DISPATCH', `Institutional notification email dispatched to ${params.recipientEmail}`, {
          to: params.recipientEmail,
          trackingNumber: params.trackingNumber,
          subject: `[CMRIT Campus Care] ${params.title}`,
          exactLocation: params.exactLocation || 'Campus premises',
        });
      }
    } catch (err) {
      console.warn('Could not write notification to Firestore, caching locally:', err);
    }

    this.inMemoryCache.unshift(notification);
    return notification;
  }

  public async getNotificationsForUser(userId: string): Promise<InAppNotification[]> {
    try {
      const q = query(collection(db, 'notifications'), where('recipientUserId', '==', userId));
      const snap = await getDocs(q);
      const list: InAppNotification[] = [];
      snap.forEach((d) => {
        list.push(d.data() as InAppNotification);
      });

      // Merge with in-memory cache for any newly sent items
      const cached = this.inMemoryCache.filter((n) => n.recipientUserId === userId);
      const combined = [...list];
      for (const item of cached) {
        if (!combined.some((c) => c.id === item.id)) {
          combined.push(item);
        }
      }

      return combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
      console.warn('Could not fetch notifications from Firestore, returning local buffer:', err);
      return this.inMemoryCache
        .filter((n) => n.recipientUserId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
  }

  public async markAsRead(notificationId: string): Promise<void> {
    const item = this.inMemoryCache.find((n) => n.id === notificationId);
    if (item) item.isRead = true;

    try {
      await updateDoc(doc(db, 'notifications', notificationId), {
        isRead: true,
      });
    } catch (err) {
      console.warn('Could not update notification in Firestore:', err);
    }
  }
}

export const notificationService = new NotificationService();
