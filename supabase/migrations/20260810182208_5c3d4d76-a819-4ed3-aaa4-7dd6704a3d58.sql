CREATE POLICY "Chat creators can add initial members"
ON public.chat_members
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.chats c
    WHERE c.id = chat_id
      AND c.created_by = auth.uid()
  )
);

ALTER FUNCTION public.create_direct_chat(uuid) SECURITY INVOKER;
ALTER FUNCTION public.create_group_chat(text, uuid[]) SECURITY INVOKER;