-- FaceFind Migration: Enable pgvector extension
-- Migration: 20261001000000_enable_pgvector.sql
-- Description: Enables the vector extension for 512-dimensional face embeddings

CREATE EXTENSION IF NOT EXISTS vector;
