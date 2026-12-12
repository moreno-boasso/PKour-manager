import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { from, Observable, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AbuseReport,
  AbuseReportStatus,
  AbuseReportTargetType,
  AdminEvent,
  AdminJam,
  AdminSpot,
  AdminSpotDetail,
  AdminUserSearchHit,
  BugReport,
  BugReportArea,
  CommunityBan,
  CommunityBanSeverity,
  CommunityItemStatus,
  CreateEventBody,
  MapBounds,
  MapSpot,
  ManagerPhoto,
  ManagerReport,
  ManagerReview,
  ManagerStats,
  ModerationStatus,
  PaginatedResponse,
  TopReportedUser,
  UserGrowthGranularity,
  UserGrowthResponse,
} from '../../shared/models/admin.model';
import { CacheService } from '../cache/cache.service';

export type SortField = 'created_at' | 'updated_at' | 'nome' | 'qualita' | 'sicurezza' | 'motivo' | 'id';
export type SortOrder = 'asc' | 'desc';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;
  private readonly cache = inject(CacheService);
  private readonly CACHE_TTL = 30_000; // 30s per liste
  private readonly DETAIL_CACHE_TTL = 60_000; // 60s per dettagli

  getStats(): Observable<ManagerStats> {
    return this.cache.wrap(
      'stats',
      this.http.get<ManagerStats>(`${this.base}/api/manager/stats`),
      this.CACHE_TTL
    );
  }

  getUserGrowth(granularity: UserGrowthGranularity): Observable<UserGrowthResponse> {
    const params = new HttpParams().set('granularity', granularity);
    return this.cache.wrap(
      `user-growth-${granularity}`,
      this.http.get<UserGrowthResponse>(`${this.base}/api/manager/stats/users`, { params }),
      60_000
    );
  }

  getReviews(
    status: ModerationStatus,
    limit: number,
    offset: number,
    spotId?: number,
    sortBy: SortField = 'created_at',
    sortOrder: SortOrder = 'desc',
    q?: string
  ): Observable<PaginatedResponse<ManagerReview>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset)
      .set('sort_by', sortBy)
      .set('sort_order', sortOrder);
    if (spotId) params = params.set('spot_id', spotId);
    if (q) params = params.set('q', q);
    const cacheKey = `reviews-${status}-${limit}-${offset}-${spotId || 'all'}-${sortBy}-${sortOrder}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<ManagerReview>>(`${this.base}/api/manager/reviews`, { params }),
      this.CACHE_TTL
    );
  }

  patchReviewStatus(userId: string, spotId: number, status: ModerationStatus): Observable<unknown> {
    // Invalida cache reviews dopo modifica
    return this.http.patch(`${this.base}/api/manager/reviews/${userId}/${spotId}/status`, { status }).pipe(
      tap(() => this.cache.invalidate('reviews-'))
    );
  }

  deleteReview(userId: string, spotId: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/manager/reviews/${userId}/${spotId}`);
  }

  getReports(
    status: string,
    limit: number,
    offset: number,
    sortBy: SortField = 'created_at',
    sortOrder: SortOrder = 'desc',
    q?: string
  ): Observable<PaginatedResponse<ManagerReport>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset)
      .set('sort_by', sortBy)
      .set('sort_order', sortOrder);
    if (q) params = params.set('q', q);
    const cacheKey = `reports-${status}-${limit}-${offset}-${sortBy}-${sortOrder}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<ManagerReport>>(`${this.base}/api/manager/reports`, { params }),
      this.CACHE_TTL
    );
  }

  patchReportStatus(id: number, status: string): Observable<unknown> {
    return this.http.patch(`${this.base}/api/manager/reports/${id}/status`, { status }).pipe(
      tap(() => this.cache.invalidate('reports-'))
    );
  }

  deleteReport(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/manager/reports/${id}`).pipe(
      tap(() => this.cache.invalidate('reports-'))
    );
  }

  getPhotos(
    status: ModerationStatus,
    limit: number,
    offset: number,
    sortBy: SortField = 'created_at',
    sortOrder: SortOrder = 'desc',
    q?: string
  ): Observable<PaginatedResponse<ManagerPhoto>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset)
      .set('sort_by', sortBy)
      .set('sort_order', sortOrder);
    if (q) params = params.set('q', q);
    const cacheKey = `photos-${status}-${limit}-${offset}-${sortBy}-${sortOrder}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<ManagerPhoto>>(`${this.base}/api/manager/photos`, { params }),
      this.CACHE_TTL
    );
  }

  patchPhotoStatus(id: number, status: ModerationStatus): Observable<unknown> {
    return this.http.patch(`${this.base}/api/manager/photos/${id}/status`, { status }).pipe(
      tap(() => this.cache.invalidate('photos-'))
    );
  }

  bulkPatchPhotoStatus(ids: number[], status: ModerationStatus): Observable<{ updated: number }> {
    return this.http.patch<{ updated: number }>(`${this.base}/api/manager/photos/bulk-status`, { ids, status }).pipe(
      tap(() => this.cache.invalidate('photos-'))
    );
  }

  deletePhoto(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/manager/photos/${id}`).pipe(
      tap(() => this.cache.invalidate('photos-'))
    );
  }

  getSpots(
    status: ModerationStatus,
    limit: number,
    offset: number,
    q?: string,
    sortBy: SortField = 'created_at',
    sortOrder: SortOrder = 'desc'
  ): Observable<PaginatedResponse<AdminSpot>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset)
      .set('sort_by', sortBy)
      .set('sort_order', sortOrder);
    if (q) params = params.set('q', q);
    const cacheKey = `spots-${status}-${limit}-${offset}-${q || 'all'}-${sortBy}-${sortOrder}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<AdminSpot>>(`${this.base}/api/admin/spots`, { params }),
      this.CACHE_TTL
    );
  }

  getSpotDetail(id: number): Observable<AdminSpotDetail> {
    return this.cache.wrap(
      `spot-detail-${id}`,
      this.http.get<AdminSpotDetail>(`${this.base}/api/admin/spots/${id}`),
      this.DETAIL_CACHE_TTL
    );
  }

  patchSpotStatus(
    id: number,
    status: ModerationStatus,
    rejectionReason?: string
  ): Observable<AdminSpotDetail> {
    const body: { status: ModerationStatus; rejection_reason?: string } = { status };
    if (status === 'rejected' && rejectionReason) {
      body.rejection_reason = rejectionReason;
    }
    return this.http.patch<AdminSpotDetail>(`${this.base}/api/admin/spots/${id}/status`, body).pipe(
      tap(() => {
        this.cache.invalidate(`spot-detail-${id}`);
        this.cache.invalidate('spots-');
        this.cache.invalidate('stats');
      })
    );
  }

  deleteSpot(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/admin/spots/${id}`).pipe(
      tap(() => {
        this.cache.invalidate(`spot-detail-${id}`);
        this.cache.invalidate('spots-');
        this.cache.invalidate('stats');
      })
    );
  }

  getEvents(
    status: CommunityItemStatus,
    limit: number,
    offset: number,
    q?: string
  ): Observable<PaginatedResponse<AdminEvent>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset);
    if (q) params = params.set('q', q);
    const cacheKey = `events-${status}-${limit}-${offset}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<AdminEvent>>(
        `${this.base}/api/manager/events`,
        { params }
      ),
      this.CACHE_TTL
    );
  }

  getEventDetail(id: number): Observable<AdminEvent> {
    return this.cache.wrap(
      `event-detail-${id}`,
      this.http.get<AdminEvent>(`${this.base}/api/manager/events/${id}`),
      this.DETAIL_CACHE_TTL
    );
  }

  approveEvent(id: number): Observable<unknown> {
    return this.http
      .patch(`${this.base}/api/manager/events/${id}/status`, {
        status: 'approved',
      })
      .pipe(
        tap(() => {
          this.cache.invalidate('events-');
          this.cache.invalidate(`event-detail-${id}`);
          this.cache.invalidate('stats');
        })
      );
  }

  rejectEvent(id: number, rejectionReason: string): Observable<unknown> {
    return this.http
      .patch(`${this.base}/api/manager/events/${id}/status`, {
        status: 'rejected',
        rejection_reason: rejectionReason,
      })
      .pipe(
        tap(() => {
          this.cache.invalidate('events-');
          this.cache.invalidate(`event-detail-${id}`);
          this.cache.invalidate('stats');
        })
      );
  }

  deleteEvent(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/manager/events/${id}`).pipe(
      tap(() => {
        this.cache.invalidate('events-');
        this.cache.invalidate(`event-detail-${id}`);
        this.cache.invalidate('stats');
      })
    );
  }

  /** Approved spots inside a map viewport — only map fields, nearest to center first. */
  getMapSpots(bounds: MapBounds, limit = 50): Observable<{ data: MapSpot[]; truncated: boolean }> {
    let params = new HttpParams().set('limit', limit);
    for (const [k, v] of Object.entries(bounds)) params = params.set(k, v.toFixed(5));
    return this.http.get<{ data: MapSpot[]; truncated: boolean }>(
      `${this.base}/api/manager/map-spots`,
      { params }
    );
  }

  createEvent(body: CreateEventBody): Observable<AdminEvent> {
    return this.http.post<AdminEvent>(`${this.base}/api/manager/events`, body).pipe(
      tap(() => {
        this.cache.invalidate('events-');
        this.cache.invalidate('stats');
      })
    );
  }

  /** Presigned upload to R2 via the existing /api/events banner endpoints (admin is the event owner). */
  uploadEventBanner(eventId: number, file: File): Observable<{ banner_url: string }> {
    return this.http
      .post<{ uploadUrl: string; publicUrl: string; objectKey: string }>(
        `${this.base}/api/events/${eventId}/banner/upload-init`,
        { mimeType: file.type, size: file.size }
      )
      .pipe(
        // fetch (not HttpClient) so the auth interceptor doesn't add headers/credentials to the R2 URL
        switchMap((init) =>
          from(
            fetch(init.uploadUrl, {
              method: 'PUT',
              headers: { 'Content-Type': file.type },
              body: file,
            }).then((r) => {
              if (!r.ok) throw new Error(`Upload banner fallito (${r.status})`);
              return init;
            })
          )
        ),
        switchMap((init) =>
          this.http.post<{ banner_url: string }>(
            `${this.base}/api/events/${eventId}/banner/upload-complete`,
            { objectKey: init.objectKey, publicUrl: init.publicUrl }
          )
        ),
        tap(() => {
          this.cache.invalidate('events-');
          this.cache.invalidate(`event-detail-${eventId}`);
        })
      );
  }

  getJams(
    status: CommunityItemStatus,
    limit: number,
    offset: number,
    q?: string
  ): Observable<PaginatedResponse<AdminJam>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset);
    if (q) params = params.set('q', q);
    const cacheKey = `jams-${status}-${limit}-${offset}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<AdminJam>>(
        `${this.base}/api/manager/jams`,
        { params }
      ),
      this.CACHE_TTL
    );
  }

  getJamDetail(id: number): Observable<AdminJam> {
    return this.cache.wrap(
      `jam-detail-${id}`,
      this.http.get<AdminJam>(`${this.base}/api/manager/jams/${id}`),
      this.DETAIL_CACHE_TTL
    );
  }

  approveJam(id: number): Observable<unknown> {
    return this.http
      .patch(`${this.base}/api/manager/jams/${id}/status`, {
        status: 'approved',
      })
      .pipe(
        tap(() => {
          this.cache.invalidate('jams-');
          this.cache.invalidate(`jam-detail-${id}`);
          this.cache.invalidate('stats');
        })
      );
  }

  rejectJam(id: number, rejectionReason: string): Observable<unknown> {
    return this.http
      .patch(`${this.base}/api/manager/jams/${id}/status`, {
        status: 'rejected',
        rejection_reason: rejectionReason,
      })
      .pipe(
        tap(() => {
          this.cache.invalidate('jams-');
          this.cache.invalidate(`jam-detail-${id}`);
          this.cache.invalidate('stats');
        })
      );
  }

  deleteJam(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/manager/jams/${id}`).pipe(
      tap(() => {
        this.cache.invalidate('jams-');
        this.cache.invalidate(`jam-detail-${id}`);
        this.cache.invalidate('stats');
      })
    );
  }

  getAbuseReports(
    status: AbuseReportStatus,
    limit: number,
    offset: number,
    targetType?: AbuseReportTargetType | '',
    q?: string
  ): Observable<PaginatedResponse<AbuseReport>> {
    let params = new HttpParams()
      .set('status', status)
      .set('limit', limit)
      .set('offset', offset);
    if (targetType) params = params.set('target_type', targetType);
    if (q) params = params.set('q', q);
    const cacheKey = `abuse-${status}-${limit}-${offset}-${targetType || 'all'}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<AbuseReport>>(
        `${this.base}/api/manager/abuse-reports`,
        { params }
      ),
      this.CACHE_TTL
    );
  }

  patchAbuseReportStatus(
    id: number,
    status: AbuseReportStatus
  ): Observable<unknown> {
    return this.http
      .patch(`${this.base}/api/manager/abuse-reports/${id}/status`, { status })
      .pipe(
        tap(() => {
          this.cache.invalidate('abuse-');
          this.cache.invalidate('stats');
          this.cache.invalidate('top-reported-users');
        })
      );
  }

  deleteAbuseReport(id: number): Observable<void> {
    return this.http
      .delete<void>(`${this.base}/api/manager/abuse-reports/${id}`)
      .pipe(
        tap(() => {
          this.cache.invalidate('abuse-');
          this.cache.invalidate('stats');
          this.cache.invalidate('top-reported-users');
        })
      );
  }

  getBugReports(
    limit: number,
    offset: number,
    area?: BugReportArea | '',
    q?: string
  ): Observable<PaginatedResponse<BugReport>> {
    let params = new HttpParams()
      .set('limit', limit)
      .set('offset', offset);
    if (area) params = params.set('area', area);
    if (q) params = params.set('q', q);
    const cacheKey = `bug-reports-${limit}-${offset}-${area || 'all'}-${q || ''}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<BugReport>>(
        `${this.base}/api/manager/bug-reports`,
        { params }
      ),
      this.CACHE_TTL
    );
  }

  resolveBugReport(id: number): Observable<void> {
    return this.http
      .delete<void>(`${this.base}/api/manager/bug-reports/${id}`)
      .pipe(
        tap(() => {
          this.cache.invalidate('bug-reports-');
          this.cache.invalidate('stats');
        })
      );
  }

  getTopReportedUsers(limit = 20): Observable<{ data: TopReportedUser[] }> {
    const params = new HttpParams().set('limit', limit);
    return this.cache.wrap(
      `top-reported-users-${limit}`,
      this.http.get<{ data: TopReportedUser[] }>(
        `${this.base}/api/manager/abuse-reports/top-users`,
        { params }
      ),
      this.CACHE_TTL
    );
  }

  searchUsers(q: string, limit = 20): Observable<{ data: AdminUserSearchHit[] }> {
    const params = new HttpParams()
      .set('q', q)
      .set('limit', String(limit));
    return this.http.get<{ data: AdminUserSearchHit[] }>(
      `${this.base}/api/manager/users/search`,
      { params }
    );
  }

  getCommunityBans(
    limit: number,
    offset: number,
    q?: string,
    includeExpired = false
  ): Observable<PaginatedResponse<CommunityBan>> {
    let params = new HttpParams()
      .set('limit', limit)
      .set('offset', offset);
    if (q) params = params.set('q', q);
    if (includeExpired) params = params.set('include_expired', 'true');
    const cacheKey = `bans-${limit}-${offset}-${q || ''}-${includeExpired}`;
    return this.cache.wrap(
      cacheKey,
      this.http.get<PaginatedResponse<CommunityBan>>(
        `${this.base}/api/manager/community-bans`,
        { params }
      ),
      this.CACHE_TTL
    );
  }

  createCommunityBan(body: {
    user_id: string;
    severity: CommunityBanSeverity;
    reason: string;
  }): Observable<CommunityBan> {
    return this.http
      .post<CommunityBan>(`${this.base}/api/manager/community-bans`, body)
      .pipe(tap(() => this.cache.invalidate('bans-')));
  }

  unbanCommunityBan(id: number): Observable<CommunityBan> {
    return this.http
      .post<CommunityBan>(
        `${this.base}/api/manager/community-bans/${id}/unban`,
        {}
      )
      .pipe(tap(() => this.cache.invalidate('bans-')));
  }
}
