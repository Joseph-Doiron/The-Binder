// =============================================================================
// ROUTE HANDLER — POST /api/profile/picture
// =============================================================================
// POST — uploads and updates the authenticated user's profile picture.
//
// Accepts a base64-encoded image (already cropped client-side).
// Stores the image in Supabase Storage and updates User.profile_picture_url.
//
// Auth:   Supabase — user must be signed in (401 otherwise)
// Errors: 400 for bad input, 413 for oversized images, 500 for upload failures
// =============================================================================

// AI-assisted: handles profile picture upload to Supabase Storage and updates profile
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createSupabaseClient } from '@/lib/supabase/server';
import { getAuthenticatedUserId } from '@/lib/auth';
import type { ApiResponse, ApiError } from '@/types';
import { uploadPictureSchema } from '@/lib/schemas/profile';
import { rejectIfUnsafe } from '@/lib/moderation/imageModeration';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseClient();
    const userId = await getAuthenticatedUserId(supabase);

    if (userId === null) {
      return NextResponse.json<ApiError>(
        { error: 'Unauthorized', message: 'You must be signed in.', statusCode: 401 },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();

    // AI-assisted: validates image upload body with Zod; distinguishes FILE_TOO_LARGE (413) from other errors (400)
    const parsed = uploadPictureSchema.safeParse(body);
    if (!parsed.success) {
      const isTooLarge = parsed.error.issues.some((i) => i.message === 'FILE_TOO_LARGE');
      return NextResponse.json<ApiError>(
        isTooLarge
          ? {
              error: 'Payload Too Large',
              message: 'Image must be smaller than 5MB.',
              statusCode: 413,
            }
          : {
              error: 'Bad Request',
              message: parsed.error.issues[0]?.message ?? 'Invalid request body.',
              statusCode: 400,
            },
        { status: isTooLarge ? 413 : 400 }
      );
    }

    // Fetch the user's existing profile picture URL before uploading so we can delete it afterwards
    // AI-assisted: reads old URL first; deletion uses service role to bypass missing DELETE RLS policy
    const { data: existingUser } = await supabase
      .from('User')
      .select('profile_picture_url')
      .eq('user_id', userId)
      .single();

    const oldProfilePictureUrl: string | null = existingUser?.profile_picture_url ?? null;

    // Remove data URI prefix if present
    const base64Data = parsed.data.image.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    const mimeType = parsed.data.mimeType;

    // Content moderation — check for NSFW content before storing
    const moderationBlock = await rejectIfUnsafe(buffer);
    if (moderationBlock) return moderationBlock;

    // Get file extension from MIME type
    // AI-assisted: maps MIME types to file extensions; WebP is now the default from client-side conversion
    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extMap[mimeType] ?? 'webp';
    const fileName = `profile-${userId}-${Date.now()}.${ext}`;
    const filePath = `profile-pictures/${userId}/${fileName}`;

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error('[POST /api/profile/picture] storage upload failed:', uploadError);
      return NextResponse.json<ApiError>(
        { error: 'Internal Server Error', message: 'Failed to upload image.', statusCode: 500 },
        { status: 500 }
      );
    }

    // Generate public URL
    const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
    const publicUrl = publicUrlData?.publicUrl;

    if (!publicUrl) {
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to generate public URL.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    // Update user profile with new picture URL
    const { error: updateError } = await supabase
      .from('User')
      .update({ profile_picture_url: publicUrl })
      .eq('user_id', userId);

    if (updateError) {
      console.error('[POST /api/profile/picture] update profile failed:', updateError);
      return NextResponse.json<ApiError>(
        {
          error: 'Internal Server Error',
          message: 'Failed to update profile picture URL.',
          statusCode: 500,
        },
        { status: 500 }
      );
    }

    // Delete the old profile picture from storage now that the DB has been updated successfully.
    // Uses the service role client because there is no DELETE RLS policy for authenticated users.
    // AI-assisted: extracts bucket-relative path from the public URL and removes the stale object
    if (oldProfilePictureUrl) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (supabaseUrl && serviceRoleKey) {
        const adminClient = createClient(supabaseUrl, serviceRoleKey);
        // Public URL format: https://<host>/storage/v1/object/public/avatars/<path>
        const bucketMarker = '/avatars/';
        const markerIndex = oldProfilePictureUrl.indexOf(bucketMarker);
        if (markerIndex !== -1) {
          const oldStoragePath = oldProfilePictureUrl.slice(markerIndex + bucketMarker.length);
          const { error: deleteError } = await adminClient.storage
            .from('avatars')
            .remove([oldStoragePath]);
          if (deleteError) {
            // Non-fatal — the new picture is already saved; log for visibility
            console.error(
              '[POST /api/profile/picture] failed to delete old profile picture:',
              deleteError
            );
          }
        }
      }
    }

    // Also update the auth user's metadata so avatar_url is available everywhere
    const { error: authUpdateError } = await supabase.auth.updateUser({
      data: { avatar_url: publicUrl },
    });

    if (authUpdateError) {
      console.error('[POST /api/profile/picture] update auth metadata failed:', authUpdateError);
      // Don't fail the request — the Supabase storage update succeeded
      // The auth metadata update is just a convenience sync
    }

    return NextResponse.json<ApiResponse<{ profilePictureUrl: string }>>({
      data: { profilePictureUrl: publicUrl },
    });
  } catch (error) {
    console.error('[POST /api/profile/picture]', error);
    return NextResponse.json<ApiError>(
      { error: 'Internal Server Error', message: 'Something went wrong.', statusCode: 500 },
      { status: 500 }
    );
  }
}
