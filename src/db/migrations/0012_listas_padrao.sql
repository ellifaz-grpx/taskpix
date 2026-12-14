-- Listas de Configurações com valores iniciais (editorias, objetivos, motivos de refação e nichos).
-- Só preenche o tipo que ainda não tem nenhum item: não mexe no que a equipe já cadastrou.
INSERT INTO "lista" ("tipo", "valor", "ordem")
SELECT v.tipo, v.valor, v.ordem
FROM (VALUES
	('editoria', 'Institucional', 0),
	('editoria', 'Bastidores', 1),
	('editoria', 'Educativo', 2),
	('editoria', 'Datas comemorativas', 3),
	('editoria', 'Promocional', 4),
	('editoria', 'Prova social', 5),
	('objetivo', 'Alcance', 0),
	('objetivo', 'Engajamento', 1),
	('objetivo', 'Relacionamento', 2),
	('objetivo', 'Conversão', 3),
	('objetivo', 'Branding', 4),
	('motivo_refacao', 'Texto ou legenda', 0),
	('motivo_refacao', 'Cores ou identidade visual', 1),
	('motivo_refacao', 'Corte ou ritmo do vídeo', 2),
	('motivo_refacao', 'Falta de timing', 3),
	('motivo_refacao', 'Informação errada no briefing', 4),
	('nicho', 'Educação', 0),
	('nicho', 'Varejo', 1),
	('nicho', 'Indústria', 2),
	('nicho', 'Saúde', 3),
	('nicho', 'Alimentação', 4),
	('nicho', 'Serviços', 5),
	('nicho', 'Beleza e estética', 6),
	('nicho', 'Imobiliário', 7),
	('nicho', 'Tecnologia', 8),
	('nicho', 'Turismo e hotelaria', 9),
	('nicho', 'Moda', 10),
	('nicho', 'Construção', 11),
	('nicho', 'Agronegócio', 12),
	('nicho', 'Esporte e academia', 13),
	('nicho', 'Jurídico', 14),
	('nicho', 'Financeiro', 15),
	('nicho', 'Automotivo', 16),
	('nicho', 'Pet', 17),
	('nicho', 'Terceiro setor', 18)
) AS v(tipo, valor, ordem)
WHERE NOT EXISTS (SELECT 1 FROM "lista" l WHERE l."tipo" = v.tipo);
