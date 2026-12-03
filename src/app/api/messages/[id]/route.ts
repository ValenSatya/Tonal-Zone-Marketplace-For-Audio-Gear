import { NextResponse } from "next/server";
import { chatRepo } from "@/lib/supabase-db";
import { requireAuth } from "@/lib/auth/guard";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/messages/[id]
 * Fetch all messages for a specific conversation
 */
export async function GET(
  request: Request,
  { params }: RouteParams
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await params;
    const conversationId = id?.trim();

    if (!conversationId) {
      return NextResponse.json(
        { success: false, error: "Conversation ID is required." },
        { status: 400 }
      );
    }

    const conversation = await chatRepo.getConversationById(conversationId);
    if (!conversation) {
      return NextResponse.json(
        { success: false, error: "Conversation not found." },
        { status: 404 }
      );
    }

    const isParticipant =
      auth.user.role === "ADMIN" ||
      conversation.buyerEmail?.toLowerCase() === auth.user.email.toLowerCase() ||
      (Boolean(auth.user.storeId) && conversation.storeId === auth.user.storeId);

    if (!isParticipant) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak ke percakapan ini." },
        { status: 403 }
      );
    }

    const messages = await chatRepo.getMessages(conversationId);

    return NextResponse.json({
      success: true,
      conversation,
      count: messages.length,
      messages,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to load messages";
    console.error("[Messages ID API] Error:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/messages/[id]
 * Mark conversation messages as read
 * Body: { role: "buyer" | "seller" }
 */
export async function PATCH(
  request: Request,
  { params }: RouteParams
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await params;
    const conversationId = id?.trim();
    const body = await request.json().catch(() => ({}));
    const role = (body.role as "buyer" | "seller") || "buyer";

    if (!conversationId) {
      return NextResponse.json(
        { success: false, error: "Conversation ID is required." },
        { status: 400 }
      );
    }

    const existingConv = await chatRepo.getConversationById(conversationId);
    if (!existingConv) {
      return NextResponse.json(
        { success: false, error: "Conversation not found." },
        { status: 404 }
      );
    }

    const isParticipant =
      auth.user.role === "ADMIN" ||
      existingConv.buyerEmail?.toLowerCase() === auth.user.email.toLowerCase() ||
      (Boolean(auth.user.storeId) && existingConv.storeId === auth.user.storeId);

    if (!isParticipant) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak." },
        { status: 403 }
      );
    }

    await chatRepo.markAsRead(conversationId, role);
    const conversation = await chatRepo.getConversationById(conversationId);

    return NextResponse.json({
      success: true,
      conversation,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to update read status";
    console.error("[Messages ID PATCH API] Error:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
