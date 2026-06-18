-- =============================================
-- CLUB ADMIN MIGRATION
-- Converts the open self-service system into a closed,
-- single-club, hierarchical system (Club Admin -> Team Manager -> Members)
-- Run in: Supabase Dashboard > SQL Editor > New Query > Paste > Run
-- =============================================

-- 1. team_members.role: add 'team_manager'
DO $$
BEGIN
  ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_role_check;
  ALTER TABLE team_members ADD CONSTRAINT team_members_role_check
    CHECK (role IN ('owner','head_coach','assistant_coach','player','administrator','media','medical','scout','parent','guest','team_manager'));
END $$;

-- 2. team_members.status: add 'pending'
DO $$
BEGIN
  ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_status_check;
  ALTER TABLE team_members ADD CONSTRAINT team_members_status_check
    CHECK (status IN ('active','inactive','suspended','pending'));
END $$;

-- 3. Team-manager delegation flag
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS is_team_manager_delegate BOOLEAN DEFAULT FALSE;

-- 4. Invitations: store full_name + phone so WhatsApp invite can prefill registration
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS phone TEXT;

-- =============================================
-- CLUB INVITATIONS (club-wide onboarding by Club Admin)
-- =============================================
CREATE TABLE IF NOT EXISTS club_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  token TEXT NOT NULL DEFAULT (substring(replace(uuid_generate_v4()::TEXT,'-',''),1,20)),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','accepted','expired')),
  invited_by UUID REFERENCES profiles(id),
  accepted_user_id UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_inv_token ON club_invitations(token);
CREATE INDEX IF NOT EXISTS idx_club_inv_email ON club_invitations(email);

ALTER TABLE club_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "club_inv_select" ON club_invitations;
DROP POLICY IF EXISTS "club_inv_insert" ON club_invitations;
DROP POLICY IF EXISTS "club_inv_update" ON club_invitations;
CREATE POLICY "club_inv_select" ON club_invitations FOR SELECT USING (is_platform_admin());
CREATE POLICY "club_inv_insert" ON club_invitations FOR INSERT WITH CHECK (is_platform_admin());
CREATE POLICY "club_inv_update" ON club_invitations FOR UPDATE USING (is_platform_admin());

-- RPC: look up club invite by token (SECURITY DEFINER so anon/new users can resolve it pre-signup)
CREATE OR REPLACE FUNCTION get_club_invite_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'id', ci.id, 'email', ci.email, 'full_name', ci.full_name,
    'phone', ci.phone, 'status', ci.status
  )
  INTO result
  FROM club_invitations ci
  WHERE ci.token = p_token AND ci.status = 'pending';
  RETURN result;
END;
$$;

-- RPC: accept a club invitation (SECURITY DEFINER so the brand-new user, who has no
-- platform-admin rights, can mark their own invite accepted right after signup)
CREATE OR REPLACE FUNCTION accept_club_invite(p_token TEXT, p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE inv RECORD;
BEGIN
  SELECT * INTO inv FROM club_invitations WHERE token = p_token AND status = 'pending';
  IF inv IS NULL THEN
    RETURN jsonb_build_object('error', 'الدعوة غير موجودة أو تم استخدامها');
  END IF;
  UPDATE club_invitations SET status = 'accepted', accepted_user_id = p_user_id WHERE id = inv.id;
  RETURN jsonb_build_object('error', NULL, 'id', inv.id);
END;
$$;

-- =============================================
-- CLUB POSITIONS (fixed catalog, editable permissions)
-- =============================================
CREATE TABLE IF NOT EXISTS club_positions (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  permissions TEXT[] DEFAULT '{}',
  is_active BOOLEAN DEFAULT TRUE
);

ALTER TABLE club_positions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "club_pos_select" ON club_positions;
DROP POLICY IF EXISTS "club_pos_insert" ON club_positions;
DROP POLICY IF EXISTS "club_pos_update" ON club_positions;
CREATE POLICY "club_pos_select" ON club_positions FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "club_pos_insert" ON club_positions FOR INSERT WITH CHECK (is_platform_admin());
CREATE POLICY "club_pos_update" ON club_positions FOR UPDATE USING (is_platform_admin());

-- Seed fixed catalog (idempotent)
INSERT INTO club_positions (key, label, permissions, is_active) VALUES
  ('club_admin', 'مدير النادي', ARRAY[
    'view_attendance','manage_attendance','add_training','add_matches','add_tournaments',
    'view_reports','add_reports','manage_leaves','invite_members','grant_points',
    'manage_points_system','manage_finance_add','manage_finance_pay','view_team_expenses',
    'manage_team_expenses','make_announcements','manage_permissions','view_parent_chat',
    'view_medical','manage_medical','manage_scouting','manage_education','manage_contracts'
  ], true),
  ('team_manager', 'مدير فريق', ARRAY[
    'view_attendance','manage_attendance','add_training','add_matches','add_tournaments',
    'view_reports','add_reports','manage_leaves','invite_members','grant_points',
    'manage_points_system','manage_finance_add','manage_finance_pay','view_team_expenses',
    'manage_team_expenses','make_announcements','manage_permissions','view_parent_chat',
    'view_medical','manage_medical','manage_scouting','manage_education','manage_contracts'
  ], true),
  ('general_staff', 'إداري عام', ARRAY[]::TEXT[], true),
  ('accountant', 'محاسب', ARRAY['manage_finance_add','manage_finance_pay','manage_team_expenses','view_team_expenses'], true)
ON CONFLICT (key) DO NOTHING;

-- =============================================
-- CLUB STAFF (assigns a club position to a user)
-- =============================================
CREATE TABLE IF NOT EXISTS club_staff (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  position_key TEXT REFERENCES club_positions(key),
  granted_by UUID REFERENCES profiles(id),
  granted_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_club_staff_user ON club_staff(user_id);

ALTER TABLE club_staff ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "club_staff_select" ON club_staff;
DROP POLICY IF EXISTS "club_staff_insert" ON club_staff;
DROP POLICY IF EXISTS "club_staff_update" ON club_staff;
DROP POLICY IF EXISTS "club_staff_delete" ON club_staff;
CREATE POLICY "club_staff_select" ON club_staff FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "club_staff_insert" ON club_staff FOR INSERT WITH CHECK (is_platform_admin());
CREATE POLICY "club_staff_update" ON club_staff FOR UPDATE USING (is_platform_admin());
CREATE POLICY "club_staff_delete" ON club_staff FOR DELETE USING (is_platform_admin());

-- =============================================
-- HELPER FUNCTIONS — UPDATE is_team_admin TO RECOGNIZE TEAM MANAGERS
-- (is_team_member unchanged: pending members still do NOT count as members)
-- =============================================
CREATE OR REPLACE FUNCTION is_team_admin(p_team_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS(SELECT 1 FROM team_members
    WHERE team_id=p_team_id AND user_id=p_user_id AND status='active' AND removed_at IS NULL
    AND (role IN ('owner','administrator','head_coach','assistant_coach','team_manager')
         OR is_team_manager_delegate = true));
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- =============================================
-- TEAM MANAGER ASSIGNMENT + PENDING MEMBER WORKFLOW (RPCs)
-- =============================================

-- RPC: assign one or more team managers to a team (club admin action, from team creation/edit)
CREATE OR REPLACE FUNCTION set_team_managers(p_team_id UUID, p_user_ids UUID[])
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid UUID;
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  FOREACH uid IN ARRAY p_user_ids LOOP
    INSERT INTO team_members(team_id, user_id, role, status, is_visible)
    VALUES (p_team_id, uid, 'team_manager', 'active', true)
    ON CONFLICT (team_id, user_id) DO UPDATE SET role = 'team_manager', status = 'active', removed_at = NULL;
  END LOOP;
END;
$$;

-- RPC: club admin stats — pending members across all teams + active member role breakdown
CREATE OR REPLACE FUNCTION get_club_admin_stats()
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE result JSONB;
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  SELECT jsonb_build_object(
    'pending_members_total', (SELECT COUNT(*) FROM team_members WHERE status = 'pending'),
    'pending_by_team', (
      SELECT jsonb_object_agg(t.name, cnt) FROM (
        SELECT team_id, COUNT(*) as cnt FROM team_members WHERE status = 'pending' GROUP BY team_id
      ) p JOIN teams t ON t.id = p.team_id
    ),
    'active_role_breakdown', (
      SELECT jsonb_object_agg(role, cnt) FROM (
        SELECT role, COUNT(*) as cnt FROM team_members
        WHERE status = 'active' AND removed_at IS NULL GROUP BY role ORDER BY cnt DESC
      ) r
    ),
    'club_invitations_pending', (SELECT COUNT(*) FROM club_invitations WHERE status = 'pending'),
    'club_staff_total', (SELECT COUNT(*) FROM club_staff)
  ) INTO result;
  RETURN result;
END;
$$;

-- =============================================
-- NOTE on tm_insert / tm_update RLS policies (team_members)
-- These already read:
--   tm_insert: WITH CHECK (is_team_admin(team_id,auth.uid()) OR auth.uid()=user_id)
--   tm_update: USING (is_team_admin(team_id,auth.uid()))
-- Since is_team_admin() above now also returns true for 'team_manager' role and for
-- is_team_manager_delegate = true, Team Managers automatically gain the ability to
-- insert pending members and update/activate them — no policy change needed here.
-- =============================================
