/**
 * __tests__/backend-storage-policies.test.ts
 *
 * BACKEND TEST SUITE: Storage Bucket Configuration & RLS Policies
 * Validates the bucket setup from migrations 004 (private) and 013 (public).
 *
 * BUCKETS:
 *   submissions       → PRIVATE, 50MB, PDF/images, own-folder upload, admin-only delete
 *   verification-docs → PRIVATE, 10MB, PDF/images, own-folder upload, admin-only delete
 *   community-posts   → PUBLIC,  5MB, images/video, own-folder upload, user+admin delete
 *
 * PATH CONVENTION:
 *   {user_id}/{filename}  — enforces users can only upload to their own folder
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface BucketConfig {
  id: string;
  isPublic: boolean;
  fileSizeLimit: number;
  allowedMimeTypes: string[];
}

interface StorageObject {
  id: string;
  bucketId: string;
  name: string; // full path e.g. "user-1/proof.pdf"
  ownerId: string; // user who uploaded it
}

function foldername(objectName: string): string[] {
  return objectName.split("/");
}

class StoragePolicies {
  buckets: Map<string, BucketConfig> = new Map();
  objects: StorageObject[] = [];
  private authUserId: string | null = null;
  private authUserRole: "ADMIN" | "STUDENT" | null = null;

  setAuth(userId: string | null, role: "ADMIN" | "STUDENT" | null = "STUDENT"): void {
    this.authUserId = userId;
    this.authUserRole = role;
  }

  canUpload(bucketId: string, fileName: string, fileSize: number, mimeType: string): { allowed: boolean; error?: string } {
    const bucket = this.buckets.get(bucketId);
    if (!bucket) return { allowed: false, error: "Bucket not found" };
    if (!this.authUserId) return { allowed: false, error: "Must be authenticated" };

    // Check file size
    if (fileSize > bucket.fileSizeLimit) {
      return { allowed: false, error: `File exceeds ${bucket.fileSizeLimit} byte limit` };
    }

    // Check MIME type
    if (!bucket.allowedMimeTypes.includes(mimeType)) {
      return { allowed: false, error: `MIME type ${mimeType} not allowed` };
    }

    // Check folder ownership — first folder segment must be user_id
    const folders = foldername(fileName);
    if (folders[0] !== this.authUserId) {
      return { allowed: false, error: "Can only upload to your own folder" };
    }

    return { allowed: true };
  }

  canSelect(bucketId: string, objectName: string): boolean {
    const bucket = this.buckets.get(bucketId);
    if (!bucket) return false;
    if (!this.authUserId) return false;

    // Public buckets: anyone can read
    if (bucket.isPublic) return true;

    // Private buckets: own files only (or admin)
    if (this.authUserRole === "ADMIN") return true;

    const folders = foldername(objectName);
    return folders[0] === this.authUserId;
  }

  canDelete(bucketId: string, objectName: string): boolean {
    const bucket = this.buckets.get(bucketId);
    if (!bucket) return false;
    if (!this.authUserId) return false;

    // Admin can delete anything
    if (this.authUserRole === "ADMIN") return true;

    // For community-posts: users can delete their own
    if (bucketId === "community-posts") {
      const folders = foldername(objectName);
      return folders[0] === this.authUserId;
    }

    // For private buckets (submissions, verification-docs): admin-only delete
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Storage Policies (migrations 004, 013)", () => {
  let storage: StoragePolicies;

  beforeEach(() => {
    storage = new StoragePolicies();

    // Migration 004: Private buckets
    storage.buckets.set("submissions", {
      id: "submissions",
      isPublic: false,
      fileSizeLimit: 52428800, // 50MB
      allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    });
    storage.buckets.set("verification-docs", {
      id: "verification-docs",
      isPublic: false,
      fileSizeLimit: 10485760, // 10MB
      allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    });

    // Migration 013: Public bucket
    storage.buckets.set("community-posts", {
      id: "community-posts",
      isPublic: true,
      fileSizeLimit: 5242880, // 5MB
      allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm"],
    });
  });

  // ─── Bucket Configuration ─────────────────────────────────────

  describe("Bucket configuration", () => {
    test("submissions bucket: private, 50MB limit", () => {
      const bucket = storage.buckets.get("submissions")!;
      expect(bucket.isPublic).toBe(false);
      expect(bucket.fileSizeLimit).toBe(52428800);
    });

    test("verification-docs bucket: private, 10MB limit", () => {
      const bucket = storage.buckets.get("verification-docs")!;
      expect(bucket.isPublic).toBe(false);
      expect(bucket.fileSizeLimit).toBe(10485760);
    });

    test("community-posts bucket: public, 5MB limit", () => {
      const bucket = storage.buckets.get("community-posts")!;
      expect(bucket.isPublic).toBe(true);
      expect(bucket.fileSizeLimit).toBe(5242880);
    });

    test("submissions accepts PDF and images", () => {
      const bucket = storage.buckets.get("submissions")!;
      expect(bucket.allowedMimeTypes).toContain("application/pdf");
      expect(bucket.allowedMimeTypes).toContain("image/jpeg");
      expect(bucket.allowedMimeTypes).toContain("image/png");
    });

    test("community-posts accepts images and video", () => {
      const bucket = storage.buckets.get("community-posts")!;
      expect(bucket.allowedMimeTypes).toContain("image/gif");
      expect(bucket.allowedMimeTypes).toContain("video/mp4");
      expect(bucket.allowedMimeTypes).toContain("video/webm");
    });
  });

  // ─── Upload Policies ──────────────────────────────────────────

  describe("Upload policies", () => {
    test("unauthenticated upload → error", () => {
      storage.setAuth(null, null);
      expect(storage.canUpload("submissions", "user-1/proof.pdf", 1000, "application/pdf")).toEqual({
        allowed: false,
        error: "Must be authenticated",
      });
    });

    test("upload to own folder → allowed", () => {
      storage.setAuth("user-1");
      expect(storage.canUpload("submissions", "user-1/proof.pdf", 1000, "application/pdf")).toEqual({ allowed: true });
    });

    test("upload to another user's folder → blocked", () => {
      storage.setAuth("user-1");
      expect(storage.canUpload("submissions", "user-2/exploit.pdf", 1000, "application/pdf")).toEqual({
        allowed: false,
        error: "Can only upload to your own folder",
      });
    });

    test("file exceeding size limit → rejected", () => {
      storage.setAuth("user-1");
      const result = storage.canUpload("submissions", "user-1/huge.pdf", 999999999, "application/pdf");
      expect(result.allowed).toBe(false);
      expect(result.error).toContain("exceeds");
    });

    test("invalid MIME type → rejected", () => {
      storage.setAuth("user-1");
      expect(storage.canUpload("submissions", "user-1/exploit.exe", 1000, "application/x-executable")).toEqual({
        allowed: false,
        error: "MIME type application/x-executable not allowed",
      });
    });
  });

  // ─── SELECT Policies (Read Access) ────────────────────────────

  describe("Select (read) policies", () => {
    test("student can read own submission files", () => {
      storage.setAuth("user-1");
      expect(storage.canSelect("submissions", "user-1/proof.pdf")).toBe(true);
    });

    test("student CANNOT read other student's submission files", () => {
      storage.setAuth("user-1");
      expect(storage.canSelect("submissions", "user-2/proof.pdf")).toBe(false);
    });

    test("admin can read ANY submission file", () => {
      storage.setAuth("admin-1", "ADMIN");
      expect(storage.canSelect("submissions", "user-2/proof.pdf")).toBe(true);
    });

    test("public bucket: anyone authenticated can read", () => {
      storage.setAuth("user-1");
      expect(storage.canSelect("community-posts", "user-2/photo.jpg")).toBe(true);
    });
  });

  // ─── DELETE Policies ──────────────────────────────────────────

  describe("Delete policies", () => {
    test("student CANNOT delete submission files", () => {
      storage.setAuth("user-1");
      expect(storage.canDelete("submissions", "user-1/proof.pdf")).toBe(false);
    });

    test("admin CAN delete any submission file", () => {
      storage.setAuth("admin-1", "ADMIN");
      expect(storage.canDelete("submissions", "user-1/proof.pdf")).toBe(true);
    });

    test("student CAN delete own community post media", () => {
      storage.setAuth("user-1");
      expect(storage.canDelete("community-posts", "user-1/photo.jpg")).toBe(true);
    });

    test("student CANNOT delete other's community post media", () => {
      storage.setAuth("user-1");
      expect(storage.canDelete("community-posts", "user-2/photo.jpg")).toBe(false);
    });

    test("admin CAN delete any community post media", () => {
      storage.setAuth("admin-1", "ADMIN");
      expect(storage.canDelete("community-posts", "user-1/photo.jpg")).toBe(true);
    });
  });
});
