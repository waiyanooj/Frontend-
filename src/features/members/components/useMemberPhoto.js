import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { readMemberPhoto } from '../api/memberPhoto.js';

export default function useMemberPhoto(member, selectedFile) {
  const id = member?.member_id ?? member?.memberId;
  const photo = useQuery({
    queryKey: ['member-photo', String(id), member?.image],
    enabled: Boolean(id && member.image && selectedFile === undefined),
    queryFn: ({ signal }) => readMemberPhoto(id, signal),
    gcTime: 0,
    staleTime: Infinity,
  });
  const source = selectedFile === undefined ? photo.data : selectedFile;
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!source) return;
    const reader = new FileReader();
    reader.onload = () => setPreview({ source, url: reader.result });
    reader.readAsDataURL(source);
    return () => reader.abort();
  }, [source]);
  return source && preview?.source === source ? preview.url : '';
}
