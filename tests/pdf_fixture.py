"""Synthetic local PDF pages with visible numbers and mixed crop/rotation."""
from hashlib import md5
from struct import pack


def rc4(key, data):
    # PDF Standard Security R2 test fixtures only. No application cryptography.
    box = list(range(256))
    j = 0
    for i in range(256):
        j = (j + box[i] + key[i % len(key)]) % 256
        box[i], box[j] = box[j], box[i]
    i = j = 0
    result = bytearray()
    for value in data:
        i = (i + 1) % 256
        j = (j + box[i]) % 256
        box[i], box[j] = box[j], box[i]
        result.append(value ^ box[(box[i] + box[j]) % 256])
    return bytes(result)


def class_pdf(password=None, allow_copy=True, total=5):
    assert 1 <= total <= 32
    names = ' '.join(f'{4 + 2 * i} 0 R' for i in range(total))
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>',
               f'<< /Type /Pages /Kids [{names}] /Count {total} >>'.encode(),
               b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    extra = ''
    file_key = None
    if password is not None:
        pad = bytes.fromhex('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a')
        padded = (password.encode('ascii') + pad)[:32]
        owner = rc4(md5((b'owner-fixture' + pad)[:32]).digest()[:5], padded)
        document_id = md5(b'WhiteboardStruct PDF fixture').digest()
        permissions = -4 if allow_copy else -20
        file_key = md5(padded + owner + pack('<i', permissions) + document_id).digest()[:5]
        user = rc4(file_key, pad)
        encryption = (f'<< /Filter /Standard /V 1 /R 2 /O <{owner.hex()}> '
                      f'/U <{user.hex()}> /P {permissions} >>').encode()
        tag = document_id.hex()
        extra = f' /Encrypt {4 + 2 * total} 0 R /ID [<{tag}> <{tag}>]'
    colors = ['0.92 0.18 0.22', '0.15 0.62 0.16', '0.12 0.27 0.85', '0.5 0.2 0.66', '0.84 0.43 0.10']
    for i in range(total):
        width, height = (660, 420) if i % 2 else (420, 630)
        content_id = 5 + 2 * i
        rotation = ' /Rotate 90' if i == 2 else ''
        objects.append((f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {width} {height}]'
                        f'{rotation} /Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>').encode())
        stream = (f'{colors[i % len(colors)]} rg 38 38 {width - 76} {height - 176} re f\n'
                  f'0 0 0 rg BT /F1 36 Tf 38 {height - 82} Td (PAGINA {i + 1}) Tj ET\n').encode()
        if file_key:
            key = md5(file_key + content_id.to_bytes(3, 'little') + b'\x00\x00').digest()[:10]
            stream = rc4(key, stream)
        objects.append(f'<< /Length {len(stream)} >>\nstream\n'.encode() + stream + b'\nendstream')
    if password is not None:
        objects.append(encryption)
    pdf = bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    offsets = []
    for i, body in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf.extend(f'{i} 0 obj\n'.encode() + body + b'\nendobj\n')
    xref = len(pdf)
    pdf.extend(f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'.encode())
    pdf.extend(b''.join(f'{offset:010} 00000 n \n'.encode() for offset in offsets))
    pdf.extend(f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R{extra} >>\nstartxref\n{xref}\n%%EOF\n'.encode())
    return bytes(pdf)
